import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const ROOT_DIR = path.dirname(__filename);
const PORT = Number(process.env.API_PORT || process.env.PORT) || 3001;
const URL = `http://localhost:${PORT}/`;
const DIST_INDEX = path.join(ROOT_DIR, "dist", "index.html");
const SERVER_ENTRY = path.join(ROOT_DIR, "server", "local-dev-api.mjs");

function checkServerReady() {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${PORT}/api/health`, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on("error", () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function openBrowser(targetUrl) {
  if (process.platform === "win32") {
    spawn("cmd", ["/c", "start", "", targetUrl], {
      detached: true,
      stdio: "ignore",
    }).unref();
  } else if (process.platform === "darwin") {
    spawn("open", [targetUrl], { detached: true, stdio: "ignore" }).unref();
  } else {
    spawn("xdg-open", [targetUrl], { detached: true, stdio: "ignore" }).unref();
  }
}

async function main() {
  if (!fs.existsSync(DIST_INDEX)) {
    console.log("First-time setup: installing dependencies and building ShikkhaBridge...");
    const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
    if (!fs.existsSync(path.join(ROOT_DIR, "node_modules"))) {
      const inst = spawnSync(npmCmd, ["install"], { cwd: ROOT_DIR, stdio: "inherit" });
      if (inst.status !== 0) process.exit(inst.status ?? 1);
    }
    const build = spawnSync(npmCmd, ["run", "build"], { cwd: ROOT_DIR, stdio: "inherit" });
    if (build.status !== 0) process.exit(build.status ?? 1);
  }

  const alreadyRunning = await checkServerReady();
  if (alreadyRunning) {
    console.log(`ShikkhaBridge is already running at ${URL}`);
    openBrowser(URL);
    return;
  }

  console.log("Starting ShikkhaBridge...");
  const child = spawn(process.execPath, [SERVER_ENTRY], {
    cwd: ROOT_DIR,
    stdio: "inherit",
    env: { ...process.env, API_PORT: String(PORT) },
  });

  child.on("exit", (code) => {
    process.exit(code ?? 0);
  });

  process.on("SIGINT", () => child.kill("SIGINT"));
  process.on("SIGTERM", () => child.kill("SIGTERM"));

  for (let i = 0; i < 40; i++) {
    if (await checkServerReady()) {
      console.log(`\nShikkhaBridge is live at ${URL}`);
      console.log("Demo accounts:");
      console.log("  Student : student@shikkhabridge.local / student1234");
      console.log("  Teacher : teacher@shikkhabridge.local / teacher1234");
      console.log("  Admin   : admin@shikkhabridge.local / admin12345678");
      console.log("\nKeep this window open while using ShikkhaBridge (Ctrl+C to stop).");
      openBrowser(URL);
      return;
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  console.log(`Server started — open ${URL} in your browser.`);
  openBrowser(URL);
}

void main();
