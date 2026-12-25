import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handleTradingRoute } from "./local-trading-routes.mjs";
import { handleAcademicsAndFlashcards } from "./local-academics-flashcards.mjs";
import {
  handleMotivationAndFeedback,
  syncLocalWorkspaceStars,
} from "./local-motivation-feedback.mjs";
import { handleSuiteRoutes } from "./local-suite-routes.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

const PORT = Number(process.env.API_PORT || process.env.PORT) || 3001;
const DATA_DIR = path.join(ROOT_DIR, "data");
const DB_FILE = path.join(DATA_DIR, "local-db.json");
const UPLOAD_DIR = path.join(ROOT_DIR, "uploads", "videos");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const SECRET =
  process.env.JWT_SECRET || "shikkhabridge-local-dev-secret-key-2026-change-me";
const THRESHOLD = 10;

const STATIC_MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".vtt": "text/vtt; charset=utf-8",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".txt": "text/plain; charset=utf-8",
};

function serveStaticDist(req, res, pathname) {
  if (!fs.existsSync(path.join(DIST_DIR, "index.html"))) return false;
  const decoded = decodeURIComponent(pathname || "/");
  let rel = decoded.replace(/^\/+/, "");
  if (!rel) rel = "index.html";
  let filePath = path.resolve(DIST_DIR, rel);
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return true;
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    // Only fall back to index.html for navigation routes (not missing asset extensions)
    if (path.extname(rel)) return false;
    filePath = path.join(DIST_DIR, "index.html");
  }
  const ext = path.extname(filePath).toLowerCase();
  const mime = STATIC_MIME[ext] || "application/octet-stream";
  const stat = fs.statSync(filePath);
  const range = req.headers.range;
  if (range && (ext === ".mp4" || ext === ".webm")) {
    const match = /bytes=(\d+)-(\d*)/.exec(range);
    if (match) {
      const start = Number(match[1]);
      const end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
        "Content-Type": mime,
      });
      if (req.method === "HEAD") return res.end(), true;
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return true;
    }
  }
  res.writeHead(200, {
    "Content-Type": mime,
    "Content-Length": stat.size,
    "Accept-Ranges": "bytes",
  });
  if (req.method === "HEAD") return res.end(), true;
  fs.createReadStream(filePath).pipe(res);
  return true;
}

const ALLOWED_VIDEO_EXTS = new Set([
  ".mp4",
  ".webm",
  ".mov",
  ".m4v",
  ".mp3",
  ".wav",
  ".m4a",
]);
const MIME_BY_EXT = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/mp4",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
};
const SAFE_VIDEO_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp4|webm|mov|m4v|mp3|wav|m4a)$/i;

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, expected] = String(stored || "").split(":");
  if (!salt || !expected) return false;
  const actual = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(
    Buffer.from(actual, "hex"),
    Buffer.from(expected, "hex"),
  );
}

function signToken(sub) {
  const payload = Buffer.from(
    JSON.stringify({ sub, iat: Date.now() }),
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SECRET)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac("sha256", SECRET)
    .update(payload)
    .digest("base64url");
  if (sig !== expected) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function seedDatabase() {
  const adminId = "acc-admin-1";
  const teacherId = "acc-teacher-1";
  const studentId = "acc-student-1";
  const now = Date.now();
  return {
    accounts: [
      {
        id: adminId,
        name: "Platform Admin",
        email: "admin@shikkhabridge.local",
        password: hashPassword("admin12345678"),
        role: "admin",
        approved: true,
      },
      {
        id: teacherId,
        name: "Tanvir Rahman",
        email: "teacher@shikkhabridge.local",
        password: hashPassword("teacher1234"),
        role: "teacher",
        approved: true,
      },
      {
        id: studentId,
        name: "Ayesha Rahman",
        email: "student@shikkhabridge.local",
        password: hashPassword("student1234"),
        role: "student",
        approved: true,
      },
    ],
    workspaces: {},
    marketPosts: [
      {
        id: "note-req-equations",
        owner: "seed-student-0",
        removed: false,
        data: {
          title: "Linear Equations Worked Examples",
          subject: "Mathematics",
          body: "Step-by-step inverse operations, word problems, and graph checks. Requesting detailed teacher notes!",
          author: "Rafi Ahmed",
          status: "requested",
          requesters: [
            "s1",
            "s2",
            "s3",
            "s4",
            "s5",
            "s6",
            "s7",
            "s8",
            "s9",
          ],
          threshold: THRESHOLD,
          votes: {},
          comments: [],
          ends: 0,
          bid: 0,
          bids: [],
          reports: [],
        },
      },
      {
        id: "note-req-kinematics",
        owner: "seed-student-1",
        removed: false,
        data: {
          title: "Kinematics & Velocity-Time Graphs",
          subject: "Physics",
          body: "Formulas, area under velocity-time graphs, and exam derivations requested by 10+ students.",
          author: "Tahmid Chowdhury",
          teacherId,
          teacherName: "Tanvir Rahman",
          status: "preparing",
          requesters: [
            "s1",
            "s2",
            "s3",
            "s4",
            "s5",
            "s6",
            "s7",
            "s8",
            "s9",
            "s10",
            "s11",
          ],
          threshold: THRESHOLD,
          thresholdReachedAt: now - 3600_000,
          votes: {},
          comments: [],
          ends: 0,
          bid: 0,
          bids: [],
          reports: [],
        },
      },
      {
        id: "note-pub-photosynthesis",
        owner: "seed-student-2",
        removed: false,
        data: {
          title: "Photosynthesis Complete Revision Notes",
          subject: "Science",
          body: "Balanced equation, light-dependent vs Calvin cycle stages, chloroplast diagrams, and limiting factors.",
          author: "Nusrat Jahan",
          teacherId,
          teacherName: "Tanvir Rahman",
          status: "published",
          notesContent:
            "PHOTOSYNTHESIS REVISION NOTES (Prepared by Tanvir Rahman)\n\n1. Overall Equation:\n6CO2 + 6H2O + Light Energy -> C6H12O6 + 6O2\n\n2. Light-Dependent Reactions (Thylakoid):\n- Chlorophyll absorbs light energy and splits water (photolysis), releasing O2.\n- Produces ATP and NADPH.\n\n3. Calvin Cycle / Light-Independent (Stroma):\n- Uses ATP and NADPH to fix CO2 into glucose.\n\n4. Limiting Factors:\nLight intensity, CO2 concentration, and temperature.",
          requesters: [
            "s1",
            "s2",
            "s3",
            "s4",
            "s5",
            "s6",
            "s7",
            "s8",
            "s9",
            "s10",
            "s11",
            "s12",
          ],
          threshold: THRESHOLD,
          thresholdReachedAt: now - 7200_000,
          publishedAt: now - 1800_000,
          startingBid: 100,
          biddingDurationMinutes: 1440,
          ends: now + 86400_000,
          bid: 180,
          bidder: "seed-student-2",
          bidderName: "Nusrat Jahan",
          bids: [
            {
              bidderId: "seed-student-2",
              bidderName: "Nusrat Jahan",
              amount: 180,
              placedAt: now - 900_000,
            },
          ],
          votes: {},
          comments: [],
          reports: [],
        },
      },
      {
        id: "note-won-persuasive",
        owner: "seed-student-3",
        removed: false,
        data: {
          title: "Persuasive Essay & Evidence Guide",
          subject: "English",
          body: "Teacher-prepared essay structure, claim/evidence templates, and counterargument guide.",
          author: "Kabir Hasan",
          teacherId,
          teacherName: "Tanvir Rahman",
          status: "published",
          notesContent:
            "PERSUASIVE ESSAY & EVIDENCE GUIDE (Prepared by Tanvir Rahman)\n\n1. Claim: State one clear, debatable thesis.\n2. Evidence: Back every claim with data, examples, or quotes.\n3. Analysis: Explain why the evidence proves your claim.\n4. Counterargument: Address one opposing viewpoint and refute it.",
          requesters: [
            "s1",
            "s2",
            "s3",
            "s4",
            "s5",
            "s6",
            "s7",
            "s8",
            "s9",
            "s10",
            "s11",
          ],
          threshold: THRESHOLD,
          thresholdReachedAt: now - 10800_000,
          publishedAt: now - 7200_000,
          startingBid: 120,
          biddingDurationMinutes: 60,
          ends: now - 60_000,
          bid: 250,
          bidder: studentId,
          bidderName: "Ayesha Rahman",
          bids: [
            {
              bidderId: studentId,
              bidderName: "Ayesha Rahman",
              amount: 250,
              placedAt: now - 300_000,
            },
          ],
          votes: {},
          comments: [],
          reports: [],
        },
      },
    ],
    payouts: [],
    courses: [],
    assignments: [],
    submissions: [],
    reports: [],
    checklist: [],
    chats: [],
    consultations: [],
  };
}

function loadDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const initial = seedDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  } catch {
    const initial = seedDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
}

const db = loadDb();
function saveDb() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 2 * 1024 * 1024) {
        reject(new Error("Payload too large."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        const params = new URLSearchParams(raw);
        resolve(Object.fromEntries(params.entries()));
      }
    });
    req.on("error", reject);
  });
}

function getAuthAccount(req, requiredRole) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const decoded = verifyToken(token);
  if (!decoded?.sub) {
    const err = new Error("Please sign in to continue.");
    err.status = 401;
    throw err;
  }
  const account = db.accounts.find((a) => a.id === decoded.sub);
  if (!account) {
    const err = new Error("Session expired. Sign in again.");
    err.status = 401;
    throw err;
  }
  if (requiredRole && account.role !== requiredRole) {
    const err = new Error("You do not have permission for this action.");
    err.status = 403;
    throw err;
  }
  if (requiredRole && !account.approved) {
    const err = new Error(
      requiredRole === "teacher"
        ? "Your teacher account is awaiting admin approval."
        : "This account is awaiting approval.",
    );
    err.status = 403;
    throw err;
  }
  return account;
}

function makeStructuredSummary(transcript, title) {
  const clean = String(transcript || "")
    .replace(/\[\d+(?:\.\d+)?s\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const sentences = clean
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 4);
  const overview =
    sentences.slice(0, 2).join(" ") ||
    `This recorded session explains the core ideas of ${title || "the lesson"}.`;
  const keyTopics = [
    title || "Core Session Topic",
    ...sentences.slice(0, 3).map((s) => s.split(/\s+/).slice(0, 5).join(" ")),
  ].slice(0, 4);
  const importantConcepts = (sentences.length ? sentences.slice(0, 3) : [overview]).map(
    (s, idx) => ({
      term: keyTopics[idx] || `Concept ${idx + 1}`,
      explanation: s,
    }),
  );
  const keyTakeaways = sentences.length ? sentences.slice(0, 4) : [overview];
  const conclusion = `In summary, "${title || "this session"}" covered ${keyTopics.slice(0, 3).join(", ")} and provides the foundation for the follow-up assignment.`;
  return {
    sessionOverview: overview,
    keyTopics,
    importantConcepts,
    keyTakeaways,
    conclusion,
    text: `Session Overview: ${overview}\n\nConclusion: ${conclusion}`,
  };
}

function makeStructuredAssignment(transcript, title) {
  const clean = String(transcript || "")
    .replace(/\[\d+(?:\.\d+)?s\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const sentences = clean
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 5);
  const f1 = sentences[0] || `Key principle taught in ${title}.`;
  const f2 = sentences[1] || f1;
  const f3 = sentences[2] || f2;
  const kw = (s) =>
    [
      ...new Set(
        s
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, "")
          .split(/\s+/)
          .filter((w) => w.length >= 4),
      ),
    ].slice(0, 5);
  return [
    {
      id: "q1",
      type: "mcq",
      prompt: `Which statement best matches what was taught in "${title}"?`,
      marks: 2,
      options: [
        f1.slice(0, 140),
        "The session states that no principles connect these ideas.",
        "This concept never depends on the given conditions.",
        "None of the concepts discussed in the video apply.",
      ],
      correctIndex: 0,
      explanation: `Directly explained in the session: ${f1}`,
    },
    {
      id: "q2",
      type: "mcq",
      prompt: `Which supporting detail was covered later in "${title}"?`,
      marks: 2,
      options: [
        "The topic avoids definitions and examples.",
        f2.slice(0, 140),
        "All outputs remain identical regardless of inputs.",
        "The lecture did not discuss any relationships.",
      ],
      correctIndex: 1,
      explanation: `From the session transcript: ${f2}`,
    },
    {
      id: "q3",
      type: "true_false",
      prompt: `True or False: ${f1}`,
      marks: 1,
      options: ["True", "False"],
      correctIndex: 0,
      explanation: `True — taught in the session.`,
    },
    {
      id: "q4",
      type: "true_false",
      prompt: `True or False: The session "${title}" taught that "${f2.slice(0, 100)}" is completely unrelated to the topic.`,
      marks: 1,
      options: ["True", "False"],
      correctIndex: 1,
      explanation: `False — the video explicitly covered: ${f2}`,
    },
    {
      id: "q5",
      type: "short_answer",
      prompt: `Short Answer: In 2–3 sentences, summarize the main idea explained in "${title}".`,
      marks: 2,
      expectedAnswer: f1,
      keywords: kw(f1),
      explanation: `Key point: ${f1}`,
    },
    {
      id: "q6",
      type: "conceptual",
      prompt: `Conceptual Question: Explain how the main concepts discussed in "${title}" connect to each other.`,
      marks: 3,
      expectedAnswer: `${f1} ${f2}`,
      keywords: kw(`${f1} ${f2}`),
      explanation: `Conceptual link: ${f1} ${f2}`,
    },
    {
      id: "q7",
      type: "application",
      prompt: `Application-Based Question: Apply the concepts taught in "${title}" to a worked example and explain each step.`,
      marks: 4,
      expectedAnswer: `Show a step-by-step example applying: ${f3}`,
      keywords: kw(f3),
      explanation: `Application principle: ${f3}`,
    },
  ];
}

function formatMarketPost(post, account) {
  const data = post.data;
  const reqs = Array.isArray(data.requesters) ? data.requesters : [];
  const threshold = data.threshold || THRESHOLD;
  const status = data.status || (data.ends > 0 ? "published" : "requested");
  const seller = data.teacherId || post.owner;
  const now = Date.now();
  const biddingOpen = status === "published" && data.ends > 0 && data.ends > now;
  const biddingEnded =
    status === "published" && data.ends > 0 && data.ends <= now;
  const isSeller = seller === account.id;
  const isPaidWinner =
    biddingEnded &&
    data.bidder === account.id &&
    data.payment?.status === "paid";
  const canAccess = isSeller || isPaidWinner;
  const payout = db.payouts.find((p) => p.id === post.id);
  return {
    id: post.id,
    title: data.title,
    subject: data.subject,
    body: data.body,
    author: data.author,
    teacherName: data.teacherName,
    teacherId: data.teacherId,
    status,
    requestCount: reqs.length,
    threshold,
    thresholdReached: reqs.length >= threshold,
    thresholdReachedAt: data.thresholdReachedAt,
    requestedByMe: reqs.includes(account.id),
    filename: data.filename,
    file: canAccess ? data.file : undefined,
    notesContent: canAccess ? data.notesContent : undefined,
    owned: isSeller,
    createdByMe: post.owner === account.id,
    winning: data.bidder === account.id,
    votes: reqs.length,
    auction: status === "published" && data.ends > 0,
    biddingOpen,
    biddingEnded,
    startingBid: data.startingBid || 50,
    biddingDurationMinutes: data.biddingDurationMinutes || 1440,
    bid: data.bid || 0,
    bidderName: data.bidderName,
    bidCount: (data.bids || []).length,
    bids: (data.bids || [])
      .slice(-12)
      .reverse()
      .map((b) => ({
        bidderName: b.bidderName,
        amount: b.amount,
        placedAt: b.placedAt,
        isMe: b.bidderId === account.id,
      })),
    ends: data.ends || 0,
    publishedAt: data.publishedAt,
    paid: data.payment?.status === "paid",
    paymentMethod: data.payment?.method,
    paymentTransaction:
      data.bidder === account.id || isSeller
        ? data.payment?.transaction
        : undefined,
    paymentPaidAt: data.payment?.paidAt,
    payout: isSeller ? payout?.status : undefined,
    comments: data.comments || [],
    vote: reqs.includes(account.id) ? 1 : 0,
  };
}

function extractYouTubeId(url) {
  const m =
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/))([A-Za-z0-9_-]{11})/.exec(
      String(url || ""),
    );
  return m ? m[1] : null;
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
    const pathname = urlObj.pathname;
    const method = req.method || "GET";

    if (pathname === "/api/health") {
      return sendJson(res, 200, { ok: true, mode: "local-dev" });
    }

    // --- Video Upload & Range Streaming ---
    if (method === "POST" && pathname === "/api/lesson/upload-video") {
      getAuthAccount(req, "teacher");
      const rawName = decodeURIComponent(
        String(req.headers["x-file-name"] || "session.mp4"),
      ).slice(0, 180);
      const ext = path.extname(rawName).toLowerCase();
      if (!ALLOWED_VIDEO_EXTS.has(ext)) {
        return sendJson(res, 400, {
          message:
            "Upload an MP4, WebM, MOV, M4V, MP3, WAV, or M4A recorded session file.",
        });
      }
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      const filename = `${crypto.randomUUID()}${ext}`;
      const target = path.join(UPLOAD_DIR, filename);
      let received = 0;
      await new Promise((resolve, reject) => {
        const out = fs.createWriteStream(target);
        req.on("data", (chunk) => {
          received += chunk.length;
          if (received > 100 * 1024 * 1024) {
            out.destroy();
            fs.unlink(target, () => { });
            reject(Object.assign(new Error("File exceeds 100 MB."), { status: 413 }));
            return;
          }
          out.write(chunk);
        });
        req.on("end", () => out.end(resolve));
        req.on("error", reject);
      });
      return sendJson(res, 200, {
        videoUrl: `/api/media/videos/${filename}`,
        filename,
        originalName: rawName,
        size: received,
      });
    }

    if (method === "GET" && pathname.startsWith("/api/media/videos/")) {
      const filename = pathname.slice("/api/media/videos/".length);
      if (!SAFE_VIDEO_RE.test(filename)) return sendJson(res, 404, { message: "Not found" });
      const filePath = path.join(UPLOAD_DIR, filename);
      if (!fs.existsSync(filePath)) return sendJson(res, 404, { message: "Not found" });
      const stat = fs.statSync(filePath);
      const ext = path.extname(filename).toLowerCase();
      const ct = MIME_BY_EXT[ext] || "application/octet-stream";
      const range = req.headers.range;
      if (range) {
        const m = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (m) {
          const start = m[1] ? Number(m[1]) : 0;
          const end = m[2] ? Math.min(stat.size - 1, Number(m[2])) : stat.size - 1;
          res.statusCode = 206;
          res.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
          res.setHeader("Accept-Ranges", "bytes");
          res.setHeader("Content-Length", String(end - start + 1));
          res.setHeader("Content-Type", ct);
          fs.createReadStream(filePath, { start, end }).pipe(res);
          return;
        }
      }
      res.statusCode = 200;
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Content-Length", String(stat.size));
      res.setHeader("Content-Type", ct);
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    const body =
      method === "POST" || method === "PUT" || method === "PATCH"
        ? await readJsonBody(req)
        : {};

    // --- Accounts ---
    if (method === "POST" && pathname === "/api/register") {
      const name = String(body.name || "").trim().slice(0, 80);
      const email = String(body.email || "").trim().toLowerCase().slice(0, 190);
      const password = String(body.password || "");
      const role = body.role === "teacher" ? "teacher" : "student";
      if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
        return sendJson(res, 400, {
          message: "Provide a name, valid email, and password of at least 8 characters.",
        });
      }
      if (db.accounts.some((a) => a.email === email)) {
        return sendJson(res, 409, { message: "Email already registered." });
      }
      const account = {
        id: crypto.randomUUID(),
        name,
        email,
        password: hashPassword(password),
        role,
        approved: role === "student",
      };
      db.accounts.push(account);
      saveDb();
      return sendJson(res, 200, {
        name: account.name,
        role: account.role,
        approved: account.approved,
        token: signToken(account.id),
      });
    }

    if (method === "POST" && pathname === "/api/login") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const account = db.accounts.find((a) => a.email === email);
      if (!account || !verifyPassword(password, account.password)) {
        return sendJson(res, 401, { message: "Invalid email or password." });
      }
      return sendJson(res, 200, {
        name: account.name,
        role: account.role,
        approved: account.approved,
        token: signToken(account.id),
      });
    }

    if (method === "GET" && pathname === "/api/session") {
      const account = getAuthAccount(req);
      return sendJson(res, 200, {
        name: account.name,
        role: account.role,
        approved: account.approved,
      });
    }

    // --- Workspace ---
    if (pathname === "/api/workspace") {
      const account = getAuthAccount(req, "student");
      if (method === "GET") {
        return sendJson(res, 200, { data: db.workspaces[account.id] || null });
      }
      if (method === "POST") {
        const nextJson = JSON.stringify(body);
        let starsAwarded = 0;
        if (JSON.stringify(db.workspaces[account.id] || null) !== nextJson) {
          db.workspaces[account.id] = body;
          const awarded = syncLocalWorkspaceStars(db, account.id, body);
          starsAwarded = awarded.reduce((s, tx) => s + tx.amount, 0);
          saveDb();
        }
        return sendJson(res, 200, { ok: true, starsAwarded });
      }
    }

    // --- Marketplace (Features 1, 2, 3: Requests, Bidding, bKash + SSLCommerz) ---
    if (method === "GET" && pathname === "/api/market") {
      const account = getAuthAccount(req);
      const list = db.marketPosts
        .filter((p) => !p.removed)
        .slice()
        .reverse()
        .map((p) => formatMarketPost(p, account));
      return sendJson(res, 200, list);
    }

    if (method === "GET" && pathname === "/api/market/notifications") {
      const account = getAuthAccount(req);
      const now = Date.now();
      const items = [];
      for (const post of db.marketPosts.filter((p) => !p.removed)) {
        const d = post.data;
        const reqs = d.requesters || [];
        const threshold = d.threshold || THRESHOLD;
        const status = d.status || (d.ends > 0 ? "published" : "requested");
        if (account.role === "teacher") {
          if (status === "requested" && reqs.length >= threshold) {
            items.push({
              id: `threshold:${post.id}`,
              kind: "threshold_reached",
              title: `${d.title} reached ${reqs.length} student requests`,
              detail: `${d.subject} · Ready for you to prepare and upload notes`,
              route: "teacher-notes",
              createdAt: d.thresholdReachedAt || now,
            });
          } else if (status === "preparing") {
            items.push({
              id: `preparing:${post.id}`,
              kind: "preparing_reminder",
              title: `Notes in progress: ${d.title}`,
              detail: `${d.subject} · Upload and publish when ready`,
              route: "teacher-notes",
              createdAt: d.thresholdReachedAt || now,
            });
          }
        } else if (account.role === "student") {
          if (
            status === "published" &&
            d.ends > 0 &&
            d.ends <= now &&
            d.bidder === account.id &&
            d.payment?.status !== "paid"
          ) {
            items.push({
              id: `won:${post.id}`,
              kind: "bidding_won",
              title: `You won the bid for "${d.title}" (৳${d.bid})`,
              detail: "Complete payment via bKash or SSLCommerz to unlock notes",
              route: "payment",
              targetId: post.id,
              createdAt: d.ends,
            });
          } else if (
            status === "published" &&
            d.ends > now &&
            reqs.includes(account.id)
          ) {
            items.push({
              id: `published:${post.id}`,
              kind: "notes_published",
              title: `Requested notes published: "${d.title}"`,
              detail: `Prepared by ${d.teacherName || d.author} · Bidding is open`,
              route: "auction",
              createdAt: d.publishedAt || now,
            });
          }
        }
      }
      return sendJson(res, 200, items.sort((a, b) => b.createdAt - a.createdAt));
    }

    if (method === "GET" && pathname.startsWith("/api/market/payment/")) {
      const account = getAuthAccount(req);
      const id = pathname.slice("/api/market/payment/".length);
      const post = db.marketPosts.find((p) => p.id === id && !p.removed);
      if (!post) return sendJson(res, 404, { message: "Notes auction not found." });
      const d = post.data;
      const isWinner = d.bidder === account.id;
      const isSeller = (d.teacherId || post.owner) === account.id;
      if (!isWinner && !isSeller) {
        return sendJson(res, 403, {
          message:
            "Only the highest bidder who won this auction can access the payment page.",
        });
      }
      const biddingEnded = d.ends > 0 && d.ends <= Date.now();
      const paid = d.payment?.status === "paid";
      const canDownload = isSeller || (isWinner && biddingEnded && paid);
      return sendJson(res, 200, {
        id: post.id,
        title: d.title,
        subject: d.subject,
        body: d.body,
        teacherName: d.teacherName || d.author,
        winningBid: d.bid,
        currency: "BDT",
        winnerName: d.bidderName || account.name,
        biddingEnded,
        ends: d.ends,
        isWinner,
        paid,
        paymentStatus: d.payment?.status || "unpaid",
        paymentMethod: d.payment?.method,
        transactionId: d.payment?.transaction,
        invoice: d.payment?.invoice,
        paidAt: d.payment?.paidAt,
        gatewayMode: "sslcommerz_sandbox",
        bkashMode: "bkash_sandbox",
        notesContent: canDownload ? d.notesContent : undefined,
        file: canDownload ? d.file : undefined,
        filename: d.filename,
      });
    }

    if (method === "POST" && (pathname === "/api/market/request" || pathname === "/api/market/note")) {
      const account = getAuthAccount(req, "student");
      const title = String(body.title || "").trim().slice(0, 120);
      const subject = String(body.subject || "").trim().slice(0, 60);
      const desc = String(body.body || "").trim().slice(0, 4000);
      if (!title || !subject || !desc) {
        return sendJson(res, 400, { message: "Fill in subject, topic title, and description." });
      }
      const post = {
        id: crypto.randomUUID(),
        owner: account.id,
        removed: false,
        data: {
          title,
          subject,
          body: desc,
          author: account.name,
          status: "requested",
          requesters: [account.id],
          threshold: THRESHOLD,
          votes: { [account.id]: 1 },
          comments: [],
          ends: 0,
          bid: 0,
          bids: [],
          reports: [],
        },
      };
      db.marketPosts.push(post);
      saveDb();
      return sendJson(res, 200, post);
    }

    if (method === "POST" && (pathname === "/api/market/toggle-request" || pathname === "/api/market/vote")) {
      const account = getAuthAccount(req, "student");
      const post = db.marketPosts.find((p) => p.id === body.id && !p.removed);
      if (!post) return sendJson(res, 404, { message: "Notes request not found." });
      const d = post.data;
      if (d.status === "published") {
        return sendJson(res, 400, { message: "Already published for bidding." });
      }
      const set = new Set(d.requesters || []);
      if (set.has(account.id)) set.delete(account.id);
      else set.add(account.id);
      d.requesters = [...set];
      const threshold = d.threshold || THRESHOLD;
      const reached = d.requesters.length >= threshold;
      if (reached && !d.thresholdReachedAt) d.thresholdReachedAt = Date.now();
      saveDb();
      return sendJson(res, 200, {
        ok: true,
        id: post.id,
        requestCount: d.requesters.length,
        threshold,
        thresholdReached: reached,
      });
    }

    if (method === "POST" && pathname === "/api/market/prepare") {
      const teacher = getAuthAccount(req, "teacher");
      const post = db.marketPosts.find((p) => p.id === body.id && !p.removed);
      if (!post) return sendJson(res, 404, { message: "Notes request not found." });
      const reqCount = (post.data.requesters || []).length;
      const threshold = post.data.threshold || THRESHOLD;
      if (reqCount < threshold) {
        return sendJson(res, 400, {
          message: `At least ${threshold} students must request this topic before a teacher can prepare notes (${reqCount}/${threshold}).`,
        });
      }
      post.data.status = "preparing";
      post.data.teacherId = teacher.id;
      post.data.teacherName = teacher.name;
      saveDb();
      return sendJson(res, 200, { ok: true, status: "preparing" });
    }

    if (method === "POST" && pathname === "/api/market/publish-notes") {
      const teacher = getAuthAccount(req, "teacher");
      const post = db.marketPosts.find((p) => p.id === body.id && !p.removed);
      if (!post) return sendJson(res, 404, { message: "Notes request not found." });
      const reqCount = (post.data.requesters || []).length;
      const threshold = post.data.threshold || THRESHOLD;
      if (reqCount < threshold) {
        return sendJson(res, 400, {
          message: `Teachers can upload notes only after ${threshold} students request the topic (${reqCount}/${threshold}).`,
        });
      }
      const duration = Math.max(2, Math.min(10080, Number(body.biddingDurationMinutes) || 1440));
      const startingBid = Math.max(10, Math.min(100000, Number(body.startingBid) || 50));
      if (body.body) post.data.body = String(body.body).slice(0, 4000);
      post.data.status = "published";
      post.data.teacherId = teacher.id;
      post.data.teacherName = teacher.name;
      post.data.notesContent = String(body.notesContent || "").slice(0, 24000);
      if (body.file) {
        post.data.file = body.file;
        post.data.filename = body.filename;
      }
      post.data.startingBid = startingBid;
      post.data.biddingDurationMinutes = duration;
      post.data.publishedAt = Date.now();
      post.data.ends = Date.now() + duration * 60_000;
      post.data.bid = 0;
      post.data.bidder = undefined;
      post.data.bidderName = undefined;
      post.data.bids = [];
      saveDb();
      return sendJson(res, 200, { ok: true, id: post.id, status: "published", ends: post.data.ends });
    }

    if (method === "POST" && pathname === "/api/market/close-bidding") {
      const teacher = getAuthAccount(req, "teacher");
      const post = db.marketPosts.find((p) => p.id === body.id && !p.removed);
      if (!post) return sendJson(res, 404, { message: "Auction not found." });
      if (post.data.teacherId && post.data.teacherId !== teacher.id) {
        return sendJson(res, 403, { message: "Only the publishing teacher can close bidding." });
      }
      post.data.ends = Date.now();
      saveDb();
      return sendJson(res, 200, {
        ok: true,
        winner: post.data.bidderName || null,
        winningBid: post.data.bid || 0,
      });
    }

    if (method === "POST" && pathname === "/api/market/bid") {
      const student = getAuthAccount(req, "student");
      const post = db.marketPosts.find((p) => p.id === body.id && !p.removed);
      if (!post) return sendJson(res, 404, { message: "Auction not found." });
      const d = post.data;
      const bid = Number(body.bid);
      const minRequired = Math.max(d.startingBid || 1, (d.bid || 0) + 1);
      if (d.status !== "published" || !d.ends || d.ends <= Date.now() || !Number.isSafeInteger(bid) || bid < minRequired) {
        return sendJson(res, 400, {
          message: `Enter a whole-taka bid of at least ৳${minRequired} while bidding is open.`,
        });
      }
      d.bid = bid;
      d.bidder = student.id;
      d.bidderName = student.name;
      d.bids = [...(d.bids || []), { bidderId: student.id, bidderName: student.name, amount: bid, placedAt: Date.now() }];
      saveDb();
      return sendJson(res, 200, { ok: true });
    }

    if (method === "POST" && pathname === "/api/market/bkash/init") {
      const student = getAuthAccount(req, "student");
      const post = db.marketPosts.find((p) => p.id === body.id && !p.removed);
      if (!post) return sendJson(res, 404, { message: "Auction not found." });
      const d = post.data;
      if (d.ends > Date.now() || d.bidder !== student.id) {
        return sendJson(res, 403, { message: "Only the winning bidder can pay after bidding ends." });
      }
      if (d.payment?.status === "paid") return sendJson(res, 200, { paid: true, transactionId: d.payment.transaction });
      const paymentId = `BKASH-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
      d.payment = { id: paymentId, invoice: paymentId, provider: "bkash_sandbox", status: "pending", url: "" };
      saveDb();
      return sendJson(res, 200, { mode: "bkash_sandbox", paymentId, invoice: paymentId, amount: d.bid, currency: "BDT" });
    }

    if (method === "POST" && pathname === "/api/market/bkash/confirm-sandbox") {
      const student = getAuthAccount(req, "student");
      const post = db.marketPosts.find((p) => p.id === body.id && !p.removed);
      if (!post) return sendJson(res, 404, { message: "Auction not found." });
      const d = post.data;
      const wallet = String(body.wallet || "").replace(/^\+?88(?=01)/, "");
      if (!/^01[3-9][0-9]{8}$/.test(wallet)) {
        return sendJson(res, 400, { message: "Enter a valid 11-digit Bangladesh bKash wallet number." });
      }
      if (!/^[0-9]{6}$/.test(String(body.otp || ""))) {
        return sendJson(res, 400, { message: "Enter the 6-digit verification OTP." });
      }
      if (!/^[0-9]{4,5}$/.test(String(body.pin || ""))) {
        return sendJson(res, 400, { message: "Enter your 4- or 5-digit bKash PIN." });
      }
      if (d.bidder !== student.id) return sendJson(res, 403, { message: "Only the winning bidder can pay." });
      const trx = `BKS${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
      d.payment = {
        ...d.payment,
        status: "paid",
        method: `bKash (${wallet.slice(0, 3)}••••${wallet.slice(-4)})`,
        transaction: trx,
        paidAt: Date.now(),
      };
      saveDb();
      return sendJson(res, 200, { paid: true, transactionId: trx, method: d.payment.method, paidAt: d.payment.paidAt });
    }

    if (method === "POST" && pathname === "/api/market/sslcommerz/init") {
      const student = getAuthAccount(req, "student");
      const post = db.marketPosts.find((p) => p.id === body.id && !p.removed);
      if (!post) return sendJson(res, 404, { message: "Auction not found." });
      const d = post.data;
      if (d.ends > Date.now() || d.bidder !== student.id) {
        return sendJson(res, 403, { message: "Only the winning bidder can pay after bidding ends." });
      }
      if (d.payment?.status === "paid") return sendJson(res, 200, { paid: true, transactionId: d.payment.transaction });
      const tranId = `SB-${crypto.randomBytes(7).toString("hex").toUpperCase()}`;
      d.payment = { id: tranId, invoice: tranId, provider: "sslcommerz_sandbox", status: "pending", url: "" };
      saveDb();
      return sendJson(res, 200, { mode: "sslcommerz_sandbox", tranId, invoice: tranId, amount: d.bid, currency: "BDT" });
    }

    if (method === "POST" && pathname === "/api/market/sslcommerz/confirm-sandbox") {
      const student = getAuthAccount(req, "student");
      const post = db.marketPosts.find((p) => p.id === body.id && !p.removed);
      if (!post) return sendJson(res, 404, { message: "Auction not found." });
      const d = post.data;
      if (d.bidder !== student.id) return sendJson(res, 403, { message: "Only the winning bidder can pay." });
      const trx = `SSLCZ-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
      d.payment = {
        ...d.payment,
        status: "paid",
        method: `SSLCommerz · ${body.method || "Nagad"}`,
        transaction: trx,
        paidAt: Date.now(),
      };
      saveDb();
      return sendJson(res, 200, { paid: true, transactionId: trx, method: d.payment.method, paidAt: d.payment.paidAt });
    }

    if (method === "POST" && pathname === "/api/market/comment") {
      const account = getAuthAccount(req);
      const post = db.marketPosts.find((p) => p.id === body.id && !p.removed);
      if (!post) return sendJson(res, 404, { message: "Not found." });
      post.data.comments = [...(post.data.comments || []), `${account.name}: ${String(body.message || "").slice(0, 1500)}`];
      saveDb();
      return sendJson(res, 200, { ok: true });
    }

    if (method === "POST" && pathname === "/api/market/report") {
      const account = getAuthAccount(req);
      const post = db.marketPosts.find((p) => p.id === body.id && !p.removed);
      if (post && !post.data.reports.includes(account.id)) {
        post.data.reports.push(account.id);
        saveDb();
      }
      return sendJson(res, 200, { ok: true });
    }

    if (method === "POST" && pathname === "/api/market/dispute") {
      getAuthAccount(req);
      const post = db.marketPosts.find((p) => p.id === body.id && !p.removed);
      if (post) {
        post.data.dispute = String(body.message || "").slice(0, 1000);
        saveDb();
      }
      return sendJson(res, 200, { ok: true });
    }

    // --- Lessons (Feature 4) ---
    if (method === "GET" && pathname === "/api/lessons") {
      return sendJson(
        res,
        200,
        db.courses.filter((c) => !c.removed).map((c) => ({ id: c.id, ...c.data })),
      );
    }

    if (method === "GET" && pathname === "/api/lessons/owned") {
      const teacher = getAuthAccount(req, "teacher");
      return sendJson(
        res,
        200,
        db.courses
          .filter((c) => !c.removed && c.data.owner === teacher.id)
          .map((c) => ({ id: c.id, ...c.data })),
      );
    }

    if (method === "GET" && pathname === "/api/youtube/connection") {
      getAuthAccount(req, "teacher");
      return sendJson(res, 200, { configured: false, connected: false, transcriptApiConfigured: false });
    }

    if (method === "POST" && pathname === "/api/lesson") {
      const teacher = getAuthAccount(req, "teacher");
      const title = String(body.title || "").trim().slice(0, 120);
      const subject = String(body.subject || "").trim().slice(0, 60);
      if (!title || !subject || !Array.isArray(body.segments) || !body.segments.length) {
        return sendJson(res, 400, { message: "Provide title, subject, and at least one segment." });
      }
      const ytId = body.videoUrl ? extractYouTubeId(body.videoUrl) : null;
      const uploaded = body.uploadedVideoUrl || "";
      const segments = body.segments.map((seg) => {
        const transcript =
          String(seg.transcript || "").trim() ||
          `[0s] Welcome to ${title} in ${subject}. [10s] This recorded session covers ${seg.title || title} step by step with key definitions, core principles, and worked examples for students.`;
        return {
          title: String(seg.title || title).slice(0, 120),
          video: uploaded || body.videoUrl || "",
          ...(ytId ? { youtubeId: ytId } : {}),
          ...(seg.startTime !== undefined ? { start: Number(seg.startTime) || 0 } : {}),
          ...(seg.endTime ? { end: Number(seg.endTime) } : {}),
          transcript,
          preparation: "ready",
          structuredSummary: makeStructuredSummary(transcript, seg.title || title),
          quizAvailable: true,
        };
      });
      const course = {
        id: crypto.randomUUID(),
        removed: false,
        data: {
          title,
          subject,
          teacher: teacher.name,
          owner: teacher.id,
          minutes: Math.max(1, Number(body.minutes) || 15),
          color: uploaded ? "peach" : "mint",
          sourceType: uploaded ? "uploaded" : "youtube",
          ...(uploaded ? { uploadedVideoUrl: uploaded } : { videoUrl: body.videoUrl, youtubeId: ytId }),
          segments,
        },
      };
      db.courses.push(course);

      // Feature 5: Auto-generate draft AI assignment for teacher review!
      const combinedTranscript = segments.map((s) => s.transcript).join("\n");
      const questions = makeStructuredAssignment(combinedTranscript, title);
      const totalMarks = questions.reduce((s, q) => s + q.marks, 0);
      const objectiveMarks = questions
        .filter((q) => q.type === "mcq" || q.type === "true_false")
        .reduce((s, q) => s + q.marks, 0);
      db.assignments.push({
        id: crypto.randomUUID(),
        courseId: course.id,
        teacherId: teacher.id,
        teacherName: teacher.name,
        title: `${title} — Session Assignment`,
        subject,
        status: "draft",
        questions,
        totalMarks,
        objectiveMarks,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        approvedAt: null,
      });
      saveDb();
      return sendJson(res, 200, { id: course.id, data: course.data });
    }

    if (method === "DELETE" && pathname.startsWith("/api/lesson/")) {
      const teacher = getAuthAccount(req, "teacher");
      const id = pathname.slice("/api/lesson/".length);
      const course = db.courses.find((c) => c.id === id && c.data.owner === teacher.id);
      if (!course) return sendJson(res, 404, { message: "Lesson not found." });
      course.removed = true;
      saveDb();
      return sendJson(res, 200, { ok: true });
    }

    if (method === "POST" && /^\/api\/lesson\/[^/]+\/captions$/.test(pathname)) {
      const teacher = getAuthAccount(req, "teacher");
      const id = pathname.split("/")[3];
      const course = db.courses.find((c) => c.id === id && c.data.owner === teacher.id && !c.removed);
      if (!course) return sendJson(res, 404, { message: "Lesson not found." });
      const idx = Number(body.segment) || 0;
      const seg = course.data.segments[idx];
      if (!seg) return sendJson(res, 404, { message: "Segment not found." });
      seg.transcript = String(body.transcript || "").slice(0, 24000);
      seg.structuredSummary = makeStructuredSummary(seg.transcript, seg.title);
      seg.preparation = "ready";
      saveDb();
      return sendJson(res, 200, { ok: true });
    }

    // --- Study (Summary, Quiz, Exam) ---
    if (method === "POST" && pathname === "/api/study/summary") {
      getAuthAccount(req);
      const structured = makeStructuredSummary(body.transcript, body.title);
      return sendJson(res, 200, { text: structured.text, structured });
    }

    if (method === "POST" && pathname === "/api/study/quiz") {
      getAuthAccount(req);

      const shuffleOptions = (options, correctIdx) => {
        if (!Array.isArray(options) || options.length <= 2) {
          return { options, correct: correctIdx };
        }
        const tagged = options.map((text, idx) => ({
          text,
          isCorrect: idx === correctIdx,
        }));
        for (let i = tagged.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [tagged[i], tagged[j]] = [tagged[j], tagged[i]];
        }
        return {
          options: tagged.map((t) => t.text),
          correct: Math.max(0, tagged.findIndex((t) => t.isCorrect)),
        };
      };

      const BUNDLED_QUIZZES = {
        "algebra:0": [
          {
            prompt: "What does a variable represent in an algebraic expression?",
            options: [
              "A symbol standing for an unknown number",
              "A fixed constant that never changes",
              "The final answer to every word problem",
              "An arithmetic operator like addition",
            ],
            correct: 0,
            explanation: "A variable (such as x or y) represents an unknown numerical value.",
            timestamp: 0,
          },
          {
            prompt: "What makes a mathematical statement an equation?",
            options: [
              "It contains at least three numbers",
              "It states that two expressions are equal",
              "It always has a negative sign",
              "It cannot contain any variables",
            ],
            correct: 1,
            explanation: "An equation uses an equals sign (=) to assert two expressions have the same value.",
            timestamp: 6,
          },
          {
            prompt: "When is a number considered a solution to an equation?",
            options: [
              "When it is larger than the right-hand side",
              "When it removes the equals sign",
              "When substituting it makes both sides equal",
              "When it is an even integer",
            ],
            correct: 2,
            explanation: "A solution makes both sides of the equation balance equally when substituted.",
            timestamp: 12,
          },
          {
            prompt: "In the equation x + 5 = 12, which value is the true solution?",
            options: ["x = 17", "x = 5", "x = 6", "x = 7"],
            correct: 3,
            explanation: "Substituting x = 7 gives 7 + 5 = 12, making both sides equal.",
            timestamp: 16,
          },
          {
            prompt: "Which part of 4y + 2 = 18 is the variable?",
            options: ["y", "4", "18", "+"],
            correct: 0,
            explanation: "The letter y is the variable representing the unknown value.",
            timestamp: 2,
          },
          {
            prompt: "Which of the following is an equation rather than just an expression?",
            options: ["3x + 7", "5a - 2", "2m + 4 = 10", "9k"],
            correct: 2,
            explanation: "Only 2m + 4 = 10 has an equals sign asserting two expressions are equal.",
            timestamp: 7,
          },
          {
            prompt: "If a = 6, does a + 4 = 11 hold true?",
            options: [
              "No, because 6 + 4 = 10, which does not equal 11",
              "Yes, because 6 + 4 = 11",
              "Yes, because any number solves an equation",
              "No, because variables cannot be even numbers",
            ],
            correct: 0,
            explanation: "Substituting a = 6 produces 10 ≠ 11, so 6 is not a solution.",
            timestamp: 13,
          },
          {
            prompt: "What happens to the two sides of a true equation when you substitute its solution?",
            options: [
              "The left side becomes double the right side",
              "Both sides evaluate to the exact same value",
              "The right side always becomes zero",
              "The variable turns into a fraction",
            ],
            correct: 1,
            explanation: "A valid solution makes the left-hand side and right-hand side equal.",
            timestamp: 15,
          },
        ],
        "algebra:1": [
          {
            prompt: "What is the primary goal when solving a one-step equation?",
            options: [
              "Multiplying every term by zero",
              "Isolating the variable on one side",
              "Combining the variable with the equals sign",
              "Converting all numbers into decimals",
            ],
            correct: 1,
            explanation: "Solving an equation means isolating the variable to reveal its value.",
            timestamp: 0,
          },
          {
            prompt: "Which inverse operation undoes addition in x + 9 = 20?",
            options: ["Addition", "Multiplication", "Subtraction", "Squaring"],
            correct: 2,
            explanation: "Subtraction is the inverse of addition, so subtracting 9 isolates x.",
            timestamp: 5,
          },
          {
            prompt: "Why must you apply the same operation to both sides of an equation?",
            options: [
              "To keep both sides balanced and equal",
              "To make the numbers larger",
              "To eliminate the variable completely",
              "Because equations can only use even numbers",
            ],
            correct: 0,
            explanation: "Equality is preserved only when identical operations apply to both sides.",
            timestamp: 11,
          },
          {
            prompt: "Solve the one-step equation: y - 6 = 15.",
            options: ["y = 9", "y = 21", "y = 11", "y = 90"],
            correct: 1,
            explanation: "Add 6 to both sides (inverse of subtracting 6) to get y = 21.",
            timestamp: 15,
          },
          {
            prompt: "Which operation isolates m in the equation 4m = 28?",
            options: [
              "Divide both sides by 4",
              "Subtract 4 from both sides",
              "Add 4 to both sides",
              "Multiply both sides by 4",
            ],
            correct: 0,
            explanation: "Division is the inverse of multiplication, giving m = 7.",
            timestamp: 6,
          },
          {
            prompt: "Solve the equation: k / 3 = 8.",
            options: ["k = 11", "k = 5", "k = 24", "k = 2.67"],
            correct: 2,
            explanation: "Multiply both sides by 3 to undo division: k = 24.",
            timestamp: 9,
          },
          {
            prompt: "If you subtract 5 from the left side of x + 5 = 13, what must you do to the right side?",
            options: [
              "Add 5 to the right side",
              "Subtract 5 from the right side",
              "Multiply the right side by 5",
              "Leave the right side unchanged",
            ],
            correct: 1,
            explanation: "Doing the same operation to both sides keeps the equation balanced.",
            timestamp: 12,
          },
          {
            prompt: "What is the solution to n + 14 = 30?",
            options: ["n = 44", "n = 14", "n = 16", "n = 2"],
            correct: 2,
            explanation: "Subtract 14 from both sides: n = 30 - 14 = 16.",
            timestamp: 16,
          },
        ],
        "algebra:2": [
          {
            prompt: "What should you do first to solve 2x + 3 = 11?",
            options: [
              "Divide by 3",
              "Subtract 3 from both sides",
              "Add 11 to both sides",
              "Multiply by 2",
            ],
            correct: 1,
            explanation: "Subtracting 3 undoes the addition and leaves 2x = 8.",
            timestamp: 0,
          },
          {
            prompt: "What is x when 2x + 3 = 11?",
            options: ["8", "5", "4", "7"],
            correct: 2,
            explanation: "After subtracting 3, divide 8 by 2 to get x = 4.",
            timestamp: 9,
          },
          {
            prompt: "What operation undoes multiplication by 2?",
            options: ["Division by 2", "Addition by 2", "Subtraction by 2", "Squaring"],
            correct: 0,
            explanation: "Division and multiplication are inverse operations.",
            timestamp: 9,
          },
          {
            prompt: "How can you check your solution to a two-step equation?",
            options: [
              "Remove x",
              "Round the number",
              "Ignore the right side",
              "Substitute x into the original equation",
            ],
            correct: 3,
            explanation: "Substitution verifies that both sides evaluate to equal values.",
            timestamp: 15,
          },
        ],
        "algebra:3": [
          {
            prompt: "What is the first step when solving an algebra word problem?",
            options: [
              "Guess a random answer and test it",
              "Identify the unknown quantity and assign it a variable",
              "Divide all numbers in the story by 2",
              "Skip reading the units in the problem",
            ],
            correct: 1,
            explanation: "Defining a clear variable for the unknown quantity anchors your equation.",
            timestamp: 0,
          },
          {
            prompt: "After defining your variable, how do you build the equation?",
            options: [
              "Add every number mentioned in the prompt",
              "Write down only the final question mark",
              "Translate the relationships in the problem into math symbols",
              "Replace the variable with 10 automatically",
            ],
            correct: 2,
            explanation: "Word phrases like 'more than', 'twice', or 'total' map directly to operations.",
            timestamp: 6,
          },
          {
            prompt: "Why should you check your solution against the original context?",
            options: [
              "To make sure the value is realistic and answers what was asked",
              "Because algebra always produces wrong answers",
              "To convert the variable into a different letter",
              "To remove the equation from your notes",
            ],
            correct: 0,
            explanation: "Context checks confirm the answer makes real-world sense.",
            timestamp: 12,
          },
          {
            prompt: "Rafi buys 3 notebooks and a ৳20 pen for ৳140 total. Which equation models one notebook's cost n?",
            options: ["3n - 20 = 140", "20n + 3 = 140", "3n + 140 = 20", "3n + 20 = 140"],
            correct: 3,
            explanation: "Three notebooks (3n) plus the ৳20 pen equals ৳140: 3n + 20 = 140.",
            timestamp: 16,
          },
        ],
        "biology:0": [
          {
            prompt: "Which two raw materials do plants combine during photosynthesis?",
            options: [
              "Glucose and oxygen",
              "Water and carbon dioxide",
              "Starch and nitrogen",
              "Oxygen and soil minerals",
            ],
            correct: 1,
            explanation: "Plants use light energy to turn water and carbon dioxide into glucose and oxygen.",
            timestamp: 0,
          },
          {
            prompt: "What is the role of chlorophyll inside chloroplasts?",
            options: [
              "Transporting water from the roots",
              "Absorbing light energy for photosynthesis",
              "Breaking down glucose into carbon dioxide",
              "Sealing the leaf surface against sunlight",
            ],
            correct: 1,
            explanation: "Chlorophyll is the green pigment in chloroplasts that captures sunlight energy.",
            timestamp: 6,
          },
          {
            prompt: "Which leaf structures allow gases to move between the leaf and the air?",
            options: ["Roots", "Stomata", "Xylem tubes", "Petals"],
            correct: 1,
            explanation: "Stomata are microscopic leaf pores that regulate gas exchange.",
            timestamp: 12,
          },
          {
            prompt: "What are the two main products created by photosynthesis?",
            options: [
              "Water and carbon dioxide",
              "Nitrogen and chlorophyll",
              "Glucose and oxygen",
              "Heat and soil",
            ],
            correct: 2,
            explanation: "Photosynthesis produces glucose for energy and releases oxygen.",
            timestamp: 16,
          },
        ],
        "biology:1": [
          {
            prompt: "Which three environmental factors control the rate of photosynthesis?",
            options: [
              "Light intensity, temperature, and carbon dioxide",
              "Wind speed, leaf color, and moon phase",
              "Soil pH, gravity, and nitrogen gas",
              "Sound waves, humidity, and petal size",
            ],
            correct: 0,
            explanation: "Light intensity, temperature, and CO2 directly govern photosynthetic rate.",
            timestamp: 0,
          },
          {
            prompt: "What is a 'limiting factor' in photosynthesis?",
            options: [
              "A nutrient that doubles plant height overnight",
              "A scarce factor that slows the process even when other factors are abundant",
              "An organelle that blocks chlorophyll",
              "The amount of oxygen released at midnight",
            ],
            correct: 1,
            explanation: "Whichever needed factor is scarcest limits the overall reaction speed.",
            timestamp: 6,
          },
          {
            prompt: "How do plants store excess glucose for later use?",
            options: ["As carbon dioxide bubbles", "As liquid oxygen", "As starch", "As chlorophyll"],
            correct: 2,
            explanation: "Plants use glucose for growth and store surplus glucose as starch.",
            timestamp: 13,
          },
          {
            prompt: "If a plant has plenty of light and warmth but very little CO2, what happens to its rate?",
            options: [
              "It speeds up infinitely",
              "It stays limited by the low CO2 level",
              "It stops needing water",
              "It converts oxygen into sunlight",
            ],
            correct: 1,
            explanation: "Carbon dioxide becomes the limiting factor holding back photosynthesis.",
            timestamp: 16,
          },
        ],
        "biology:2": [
          {
            prompt: "How does photosynthesis affect atmospheric gas levels?",
            options: [
              "It releases oxygen and removes carbon dioxide",
              "It removes oxygen and releases carbon dioxide",
              "It removes both oxygen and nitrogen",
              "It has no effect on atmospheric gases",
            ],
            correct: 0,
            explanation: "Photosynthesis draws in CO2 and releases O2 into the air.",
            timestamp: 0,
          },
          {
            prompt: "Which biological process uses oxygen and releases carbon dioxide?",
            options: ["Transpiration", "Respiration", "Pollination", "Germination only"],
            correct: 1,
            explanation: "Respiration consumes oxygen to release energy and gives off carbon dioxide.",
            timestamp: 6,
          },
          {
            prompt: "How are photosynthesis and respiration linked in living systems?",
            options: [
              "They are completely unrelated reactions",
              "They both only consume oxygen",
              "They form a cycle that exchanges oxygen and carbon dioxide",
              "Respiration happens only in rocks",
            ],
            correct: 2,
            explanation: "Outputs of photosynthesis feed respiration, and CO2 from respiration feeds photosynthesis.",
            timestamp: 12,
          },
          {
            prompt: "Why are green plants essential for maintaining breathable air?",
            options: [
              "They continuously replenish oxygen while removing excess CO2",
              "They convert oxygen into solid starch",
              "They stop all respiration",
              "They seal stomata permanently",
            ],
            correct: 0,
            explanation: "Green plants continually generate oxygen and absorb atmospheric carbon dioxide.",
            timestamp: 16,
          },
        ],
        "english:0": [
          {
            prompt: "What does the term 'audience' mean in writing?",
            options: [
              "The intended reader of a piece of writing",
              "The total number of pages in a book",
              "The font size chosen by the publisher",
              "A list of difficult vocabulary words",
            ],
            correct: 0,
            explanation: "Your audience is the specific reader or group you are writing for.",
            timestamp: 0,
          },
          {
            prompt: "Which two writing decisions are shaped directly by your purpose?",
            options: [
              "Page margins and ink color",
              "Tone and structure",
              "Book price and cover art",
              "Title length and alphabetical order",
            ],
            correct: 1,
            explanation: "Your purpose determines the appropriate tone and structural organization.",
            timestamp: 6,
          },
          {
            prompt: "Why does a writer include evidence?",
            options: [
              "To make paragraphs longer without meaning",
              "To distract readers from the main claim",
              "To support the claims readers are asked to accept",
              "To avoid choosing an audience",
            ],
            correct: 2,
            explanation: "Evidence backs up your claims with verifiable reasons and examples.",
            timestamp: 11,
          },
          {
            prompt: "What tone best fits a formal proposal addressed to a school principal?",
            options: [
              "Casual slang and abbreviations",
              "Respectful, clear, and well-evidenced",
              "Sarcastic and exaggerated",
              "Unstructured stream of consciousness",
            ],
            correct: 1,
            explanation: "Matching tone to an institutional audience requires clarity and respect.",
            timestamp: 15,
          },
        ],
        "english:1": [
          {
            prompt: "What is the job of a topic sentence in a paragraph?",
            options: [
              "To introduce the main idea of the paragraph",
              "To list unrelated quotes at the end",
              "To summarize the entire textbook",
              "To replace the essay's conclusion",
            ],
            correct: 0,
            explanation: "A topic sentence announces the central idea that the paragraph develops.",
            timestamp: 0,
          },
          {
            prompt: "What follows a topic sentence to back up your point?",
            options: [
              "A blank line",
              "Supporting evidence such as facts or examples",
              "A completely different thesis",
              "Unrelated personal greetings",
            ],
            correct: 1,
            explanation: "Supporting evidence gives concrete backing to your topic sentence.",
            timestamp: 6,
          },
          {
            prompt: "Why is an explanation needed after presenting evidence?",
            options: [
              "To repeat the exact same quote verbatim",
              "To change the essay's topic mid-paragraph",
              "To connect the evidence back to the main argument",
              "To shorten the paragraph to one line",
            ],
            correct: 2,
            explanation: "An explanation explicitly links your evidence to your main argument.",
            timestamp: 11,
          },
          {
            prompt: "Which paragraph order builds the strongest argumentative structure?",
            options: [
              "Explanation → Random Quote → Unrelated Ending",
              "Topic Sentence → Supporting Evidence → Connecting Explanation",
              "Conclusion → Question → Blank Space",
              "Evidence Only → No Topic Sentence",
            ],
            correct: 1,
            explanation: "Topic sentence, evidence, and explanation create a cohesive argument.",
            timestamp: 15,
          },
        ],
      };

      const prevPrompts = new Set(
        (Array.isArray(body.previousPrompts) ? body.previousPrompts : []).map(
          (p) =>
            String(p || "")
              .replace(/^question\s*\d+\s*[:.-]\s*/i, "")
              .trim()
              .toLowerCase(),
        ),
      );

      const bundleKey = `${String(body.lessonId || "")}:${Number(body.segment)}`;
      if (BUNDLED_QUIZZES[bundleKey]) {
        const pool = BUNDLED_QUIZZES[bundleKey];
        const unseen = pool.filter(
          (q) => !prevPrompts.has(q.prompt.trim().toLowerCase()),
        );
        const picked = [];
        const usedPrompts = new Set();
        for (const q of [...unseen, ...pool]) {
          const key = q.prompt.trim().toLowerCase();
          if (usedPrompts.has(key)) continue;
          usedPrompts.add(key);
          picked.push(q);
          if (picked.length === 4) break;
        }
        const curated = picked.map((q) => {
          const mixed = shuffleOptions(q.options, q.correct);
          return { ...q, options: mixed.options, correct: mixed.correct };
        });
        return sendJson(res, 200, curated);
      }

      // Dynamic, varied transcript-based quiz for uploaded & YouTube lessons
      const rawTranscript = String(body.transcript || "");
      const segTitle = String(body.title || "this lesson segment").trim();
      const segNum = Number.isFinite(Number(body.segment)) ? Number(body.segment) : 0;
      const rotationOffset = prevPrompts.size;

      // Parse timestamped lines if present like [12s] ...
      const timestampMatches = [...rawTranscript.matchAll(/\[(\d+)(?:\.\d+)?s\]/g)].map(
        (m) => Number(m[1]),
      );
      const clean = rawTranscript
        .replace(/\[\d+(?:\.\d+)?s\]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const sents = clean
        .split(/(?<=[.!?।])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.split(/\s+/).length >= 4);

      const stop = new Set([
        "which", "about", "their", "there", "these", "those", "where", "while",
        "because", "through", "between", "should", "could", "would", "after",
        "before", "other", "every", "first", "second", "third", "using", "based",
        "video", "lesson", "segment", "today", "going", "learn", "about", "explain",
      ]);
      const keywords = Array.from(
        new Set(
          (clean.match(/\b[A-Za-z]{5,}\b/g) || []).filter(
            (w) => !stop.has(w.toLowerCase()),
          ),
        ),
      );

      const pickFact = (i) =>
        sents[(i + segNum + rotationOffset) % Math.max(1, sents.length)] ||
        `This segment covers the core principles of ${segTitle}.`;
      const pickTs = (i) =>
        timestampMatches[i % Math.max(1, timestampMatches.length)] ?? i * 8;

      const f0 = pickFact(0);
      const f1 = pickFact(1);
      const f2 = pickFact(2);
      const f3 = pickFact(3);
      const kw0 = keywords[0] || segTitle.split(/\s+/)[0] || "concept";
      const kw1 = keywords[1] || "method";
      const kw2 = keywords[2] || "principle";
      const kw3 = keywords[3] || "application";

      const blankWord =
        keywords.find((w) => new RegExp(`\\b${w}\\b`, "i").test(f0)) || kw0;
      const blankPrompt = f0.replace(new RegExp(`\\b${blankWord}\\b`, "i"), "_____");

      const distractorsForBlank = Array.from(
        new Set(
          [...keywords.filter((w) => w.toLowerCase() !== blankWord.toLowerCase()), "equilibrium", "constant", "hypothesis", "variable"],
        ),
      ).slice(0, 3);

      const rawQs = [
        {
          prompt: `Fill in the missing key term from "${segTitle}": "${blankPrompt}"`,
          options: [blankWord, ...distractorsForBlank],
          correct: 0,
          explanation: `In "${segTitle}", the complete statement is: ${f0}`,
          timestamp: pickTs(0),
        },
        {
          prompt: `Which detail is accurately explained during "${segTitle}"?`,
          options: [
            f1,
            `${kw0} is never connected to ${kw1} in this topic.`,
            `The instructor recommends ignoring ${kw2} completely.`,
            `${segTitle} applies only when all variables equal zero.`,
          ],
          correct: 0,
          explanation: f1,
          timestamp: pickTs(1),
        },
        {
          prompt: `True or False: ${f2}`,
          options: ["True", "False"],
          correct: 0,
          explanation: `True — directly taught in "${segTitle}": ${f2}`,
          timestamp: pickTs(2),
        },
        {
          prompt: `What is an essential takeaway from "${segTitle}" for applying ${kw0}?`,
          options: [
            f3,
            `Skip verifying ${kw3} whenever solving new problems.`,
            `Replace ${kw0} with an unrelated estimate without checking.`,
            `Avoid linking ${kw1} to any worked examples.`,
          ],
          correct: 0,
          explanation: f3,
          timestamp: pickTs(3),
        },
      ];

      const varied = rawQs.map((q) => {
        const mixed = shuffleOptions(q.options, q.correct);
        return { ...q, options: mixed.options, correct: mixed.correct };
      });
      return sendJson(res, 200, varied);
    }

    if (method === "POST" && pathname === "/api/study/exam") {
      getAuthAccount(req);
      const topics = String(body.transcript || "")
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      return sendJson(res, 200, [
        `Time available: ${Number(body.minutes) || 30} minutes.`,
        ...(topics.length ? topics : ["Core syllabus"]).map(
          (t) => `Explain ${t} with a worked example and justify your steps.`,
        ),
      ]);
    }

    // --- Assignments (Feature 5) ---
    if (method === "GET" && pathname === "/api/assignments/teacher") {
      const teacher = getAuthAccount(req, "teacher");
      const ownCourses = db.courses.filter((c) => !c.removed && c.data.owner === teacher.id);
      const result = ownCourses.map((c) => {
        const a = db.assignments.find((item) => item.courseId === c.id) || null;
        const subs = a ? db.submissions.filter((s) => s.assignmentId === a.id) : [];
        return {
          courseId: c.id,
          courseTitle: c.data.title,
          subject: c.data.subject,
          assignment: a,
          submissionCount: subs.length,
          submissions: subs,
        };
      });
      return sendJson(res, 200, result);
    }

    if (method === "POST" && pathname.startsWith("/api/assignments/generate/")) {
      const teacher = getAuthAccount(req, "teacher");
      const courseId = pathname.slice("/api/assignments/generate/".length);
      const course = db.courses.find((c) => c.id === courseId && c.data.owner === teacher.id && !c.removed);
      if (!course) return sendJson(res, 404, { message: "Lesson not found." });
      const transcript = course.data.segments.map((s) => s.transcript).join("\n");
      const questions = makeStructuredAssignment(transcript, course.data.title);
      const totalMarks = questions.reduce((s, q) => s + q.marks, 0);
      const objectiveMarks = questions
        .filter((q) => q.type === "mcq" || q.type === "true_false")
        .reduce((s, q) => s + q.marks, 0);
      let existing = db.assignments.find((a) => a.courseId === course.id);
      if (existing) {
        Object.assign(existing, {
          questions,
          totalMarks,
          objectiveMarks,
          status: "draft",
          approvedAt: null,
          updatedAt: new Date().toISOString(),
        });
      } else {
        existing = {
          id: crypto.randomUUID(),
          courseId: course.id,
          teacherId: teacher.id,
          teacherName: teacher.name,
          title: `${course.data.title} — Session Assignment`,
          subject: course.data.subject,
          status: "draft",
          questions,
          totalMarks,
          objectiveMarks,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          approvedAt: null,
        };
        db.assignments.push(existing);
      }
      saveDb();
      return sendJson(res, 200, existing);
    }

    if (method === "PUT" && /^\/api\/assignments\/[^/]+$/.test(pathname)) {
      const teacher = getAuthAccount(req, "teacher");
      const id = pathname.split("/")[3];
      const a = db.assignments.find((item) => item.id === id && item.teacherId === teacher.id);
      if (!a) return sendJson(res, 404, { message: "Assignment not found." });
      if (body.title) a.title = String(body.title).slice(0, 160);
      if (Array.isArray(body.questions)) {
        a.questions = body.questions;
        a.totalMarks = a.questions.reduce((s, q) => s + (Number(q.marks) || 1), 0);
        a.objectiveMarks = a.questions
          .filter((q) => q.type === "mcq" || q.type === "true_false")
          .reduce((s, q) => s + (Number(q.marks) || 1), 0);
      }
      if (body.approve === true) {
        a.status = "approved";
        a.approvedAt = new Date().toISOString();
      }
      a.updatedAt = new Date().toISOString();
      saveDb();
      return sendJson(res, 200, a);
    }

    if (method === "POST" && /^\/api\/assignments\/[^/]+\/(approve|unpublish)$/.test(pathname)) {
      const teacher = getAuthAccount(req, "teacher");
      const [, , , id, act] = pathname.split("/");
      const a = db.assignments.find((item) => item.id === id && item.teacherId === teacher.id);
      if (!a) return sendJson(res, 404, { message: "Assignment not found." });
      a.status = act === "approve" ? "approved" : "draft";
      a.approvedAt = act === "approve" ? new Date().toISOString() : null;
      saveDb();
      return sendJson(res, 200, a);
    }

    if (method === "GET" && pathname === "/api/assignments/student") {
      const student = getAuthAccount(req, "student");
      const approved = db.assignments.filter((a) => a.status === "approved");
      const pendingCourseIds = db.assignments
        .filter((a) => a.status === "draft")
        .map((a) => a.courseId);
      return sendJson(res, 200, {
        assignments: approved.map((a) => {
          const sub =
            db.submissions.find(
              (s) => s.assignmentId === a.id && s.studentId === student.id,
            ) || null;
          return {
            ...a,
            questions: a.questions.map((q) => ({
              id: q.id,
              type: q.type,
              prompt: q.prompt,
              marks: q.marks,
              options: q.options,
              ...(sub
                ? {
                  correctIndex: q.correctIndex,
                  expectedAnswer: q.expectedAnswer,
                  explanation: q.explanation,
                }
                : {}),
            })),
            submission: sub,
          };
        }),
        pendingCourseIds,
      });
    }

    if (method === "POST" && /^\/api\/assignments\/[^/]+\/submit$/.test(pathname)) {
      const student = getAuthAccount(req, "student");
      const id = pathname.split("/")[3];
      const a = db.assignments.find((item) => item.id === id && item.status === "approved");
      if (!a) return sendJson(res, 403, { message: "Assignment is not approved yet." });
      const ans = body.answers || {};
      let objectiveScore = 0,
        objectiveTotal = 0,
        subjectiveScore = 0,
        subjectiveTotal = 0;
      const questionResults = a.questions.map((q) => {
        const val = ans[q.id];
        const isObj = q.type === "mcq" || q.type === "true_false";
        if (isObj) {
          objectiveTotal += q.marks;
          const picked = val === undefined || val === "" ? -1 : Number(val);
          const correct = picked === q.correctIndex;
          const earnedMarks = correct ? q.marks : 0;
          objectiveScore += earnedMarks;
          const expected = q.options?.[q.correctIndex] || "";
          return {
            questionId: q.id,
            type: q.type,
            isObjective: true,
            correct,
            earnedMarks,
            maxMarks: q.marks,
            studentAnswer: picked >= 0 ? picked : null,
            expectedAnswer: expected,
            explanation: q.explanation || "",
            feedback: correct
              ? `Correct! +${q.marks}/${q.marks} marks.`
              : `Incorrect (0/${q.marks}). Correct answer: ${expected}.`,
          };
        }
        subjectiveTotal += q.marks;
        const text = String(val || "").trim();
        const words = text.split(/\s+/).filter(Boolean);
        const lower = text.toLowerCase();
        const kws = q.keywords || [];
        const matched = kws.filter((k) => lower.includes(k.toLowerCase()));
        let ratio = 0;
        if (words.length >= 6) {
          ratio = kws.length
            ? Math.min(1, (matched.length / Math.min(kws.length, 4)) * 0.75 + 0.25)
            : 0.75;
        } else if (words.length > 0) ratio = 0.25;
        const earnedMarks = Math.min(q.marks, Math.round(q.marks * ratio));
        subjectiveScore += earnedMarks;
        return {
          questionId: q.id,
          type: q.type,
          isObjective: false,
          earnedMarks,
          maxMarks: q.marks,
          studentAnswer: text,
          expectedAnswer: q.expectedAnswer || "",
          explanation: q.explanation || "",
          feedback: matched.length
            ? `Good coverage of key concepts (${matched.join(", ")}). Assessed ${earnedMarks}/${q.marks} marks.`
            : `Answer recorded (${earnedMarks}/${q.marks} marks). Compare with the model answer below.`,
        };
      });
      const totalScore = objectiveScore + subjectiveScore;
      const totalMarks = objectiveTotal + subjectiveTotal;
      const pct = totalMarks ? Math.round((totalScore / totalMarks) * 100) : 0;
      const record = {
        id: crypto.randomUUID(),
        assignmentId: a.id,
        courseId: a.courseId,
        studentId: student.id,
        studentName: student.name,
        answers: ans,
        objectiveScore,
        objectiveTotal,
        subjectiveScore,
        subjectiveTotal,
        totalScore,
        totalMarks,
        questionResults,
        overallFeedback: `You scored ${totalScore}/${totalMarks} (${pct}%) with ${objectiveScore}/${objectiveTotal} on auto-checked objective questions.`,
        submittedAt: new Date().toISOString(),
      };
      db.submissions = db.submissions.filter(
        (s) => !(s.assignmentId === a.id && s.studentId === student.id),
      );
      db.submissions.push(record);
      saveDb();
      return sendJson(res, 200, record);
    }

    // --- Admin Moderation ---
    if (method === "GET" && pathname === "/api/admin") {
      getAuthAccount(req, "admin");
      const activePosts = db.marketPosts.filter((p) => !p.removed);
      return sendJson(res, 200, {
        users: db.accounts.length,
        sessions: db.consultations.length,
        payouts: db.payouts,
        activeBids: activePosts
          .filter((p) => p.data.ends > Date.now())
          .reduce((s, p) => s + (p.data.bid || 0), 0),
        teachers: db.accounts
          .filter((a) => a.role === "teacher" && !a.approved)
          .map((a) => ({ id: a.id, name: a.name })),
        reports: [
          ...db.reports,
          ...activePosts
            .filter((p) => (p.data.reports || []).length)
            .map((p) => ({ id: p.id, kind: "notes", title: p.data.title })),
        ],
        disputes: activePosts
          .filter((p) => p.data.dispute)
          .map((p) => ({ id: p.id, title: `${p.data.title}: ${p.data.dispute}` })),
        feedback: [],
      });
    }

    if (method === "GET" && pathname === "/api/admin/transcript-api") {
      getAuthAccount(req, "admin");
      return sendJson(res, 200, { configured: false, editable: false });
    }

    if (method === "POST" && pathname.startsWith("/api/admin/")) {
      getAuthAccount(req, "admin");
      const action = pathname.slice("/api/admin/".length);
      if (action === "approve") {
        const t = db.accounts.find((a) => a.id === body.id && a.role === "teacher");
        if (t) t.approved = true;
        saveDb();
        return sendJson(res, 200, { ok: true });
      }
      const post = db.marketPosts.find((p) => p.id === body.id);
      if (action === "remove" && post) post.removed = true;
      if (action === "dismiss" && post) post.data.reports = [];
      if (action === "resolve" && post) delete post.data.dispute;
      saveDb();
      return sendJson(res, 200, { ok: true });
    }

    if (
      handleTradingRoute({
        method,
        pathname,
        urlObj,
        body,
        req,
        res,
        db,
        saveDb,
        sendJson,
        getAuthAccount,
      })
    ) {
      return;
    }

    if (
      handleAcademicsAndFlashcards({
        method,
        pathname,
        urlObj,
        body,
        req,
        res,
        db,
        saveDb,
        sendJson,
        getAuthAccount,
      })
    ) {
      return;
    }

    if (
      handleMotivationAndFeedback({
        method,
        pathname,
        body,
        req,
        res,
        db,
        saveDb,
        sendJson,
        getAuthAccount,
      })
    ) {
      return;
    }

    if (
      handleSuiteRoutes({
        method,
        pathname,
        urlObj,
        body,
        req,
        res,
        db,
        saveDb,
        sendJson,
        getAuthAccount,
      })
    ) {
      return;
    }

    // --- Supporting routes for other tabs so signed-in dashboard has zero errors ---
    if (pathname === "/api/tutor-chats") {
      getAuthAccount(req);
      const tutors = db.accounts
        .filter((a) => a.role === "teacher" && a.approved)
        .map((a) => ({ id: a.id, name: a.name }));
      return sendJson(res, 200, { tutors, chats: db.chats });
    }
    if (pathname === "/api/consultations") {
      getAuthAccount(req);
      return sendJson(res, 200, db.consultations);
    }

    if (
      (method === "GET" || method === "HEAD") &&
      !pathname.startsWith("/api/") &&
      serveStaticDist(req, res, pathname)
    ) {
      return;
    }

    return sendJson(res, 404, { message: `Endpoint not found: ${pathname}` });
  } catch (err) {
    const status = err?.status || 500;
    return sendJson(res, status, {
      message: err instanceof Error ? err.message : "Server error.",
    });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`ShikkhaBridge Local Dev API running on http://127.0.0.1:${PORT}`);
});
