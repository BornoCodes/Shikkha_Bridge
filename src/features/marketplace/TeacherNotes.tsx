import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Bell,
  Check,
  Clock3,
  FileUp,
  Gavel,
  LockKeyhole,
  Users,
} from "lucide-react";
import { api } from "../../shared/api";
import { field, fileData } from "../../shared/forms";
import type { Props } from "../../app/page-props";
import { formatRemaining, type MarketRow } from "./marketplace.model";

export function TeacherNotes({ session, notice }: Props) {
  const [rows, setRows] = useState<MarketRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadingId, setUploadingId] = useState("");
  const [busyId, setBusyId] = useState("");
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    if (!session) return;
    try {
      setRows(await api<MarketRow[]>("/market", undefined, session.token));
    } catch (e) {
      notice(e instanceof Error ? e.message : "Could not load notes requests.");
    } finally {
      setLoading(false);
    }
  }, [session, notice]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (session?.role !== "teacher" || !session.approved) {
    return (
      <div className="panel">
        Only approved teachers can prepare and upload notes.
      </div>
    );
  }

  const markPreparing = async (note: MarketRow) => {
    setBusyId(note.id);
    try {
      await api("/market/prepare", { id: note.id }, session.token);
      notice(`"${note.title}" marked as Being Prepared.`);
      await load();
    } catch (e) {
      notice(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setBusyId("");
    }
  };

  const publishNotes = async (
    e: FormEvent<HTMLFormElement>,
    note: MarketRow,
  ) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const notesContent = field(data, "notesContent");
    const startingBid = Number(field(data, "startingBid") || "50");
    const biddingDurationMinutes = Number(
      field(data, "biddingDurationMinutes") || "60",
    );
    const file = data.get("file");

    let upload: { file?: string; filename?: string } = {};
    if (file instanceof File && file.size > 0) {
      if (file.size > 750000) {
        notice("Choose an attachment under 750 KB.");
        return;
      }
      upload = { file: await fileData(file), filename: file.name };
    }
    if (!notesContent && !upload.file) {
      notice("Write notes text or attach a notes file.");
      return;
    }

    setBusyId(note.id);
    try {
      await api(
        "/market/publish-notes",
        {
          id: note.id,
          notesContent,
          startingBid,
          biddingDurationMinutes,
          ...upload,
        },
        session.token,
      );
      setUploadingId("");
      notice(`Notes published! Bidding is now open for "${note.title}".`);
      await load();
    } catch (err) {
      notice(err instanceof Error ? err.message : "Could not publish notes.");
    } finally {
      setBusyId("");
    }
  };

  const closeBidding = async (note: MarketRow) => {
    setBusyId(note.id);
    try {
      const res = await api<{ winner: string | null; winningBid: number }>(
        "/market/close-bidding",
        { id: note.id },
        session.token,
      );
      notice(
        res.winner
          ? `Bidding ended! ${res.winner} won at ৳${res.winningBid} and can now pay.`
          : "Bidding ended with no bids.",
      );
      await load();
    } catch (err) {
      notice(err instanceof Error ? err.message : "Could not end bidding.");
    } finally {
      setBusyId("");
    }
  };

  return (
    <div className="page-stack">
      <p>
        Only approved teachers can upload notes, and only after a topic reaches{" "}
        <strong>10 student requests</strong>. Once published, students bid to
        purchase the notes.
      </p>

      {loading && <div className="panel">Loading student requests…</div>}

      {rows.map((note) => {
        const canUpload =
          note.status !== "published" && note.requestCount >= note.threshold;

        return (
          <article className="panel page-stack" key={note.id}>
            <div className="panel-heading">
              <div>
                <p className="subject">
                  {note.subject.toUpperCase()} ·{" "}
                  <Users size={13} className="inline" /> {note.requestCount} /{" "}
                  {note.threshold} requests
                </p>
                <h2>{note.title}</h2>
              </div>
              <span className="week-pill">
                {note.status === "published"
                  ? note.paid
                    ? `Paid (৳${note.bid})`
                    : note.biddingOpen
                      ? formatRemaining(note.ends, now)
                      : "Bidding Ended"
                  : note.status === "preparing"
                    ? "Being Prepared"
                    : note.thresholdReached
                      ? "10+ Requests · Ready"
                      : "Waiting for 10 Requests"}
              </span>
            </div>

            <p>{note.body}</p>

            {/* Locked below 10 requests */}
            {note.status === "requested" && !note.thresholdReached && (
              <button
                type="button"
                className="button outline justify-self-start"
                disabled
              >
                <LockKeyhole size={14} /> Upload Locked — Needs{" "}
                {note.threshold - note.requestCount} more student requests
              </button>
            )}

            {/* Unlocked at >= 10 requests */}
            {canUpload && (
              <div className="controls">
                {note.status === "requested" && (
                  <button
                    type="button"
                    className="button outline"
                    disabled={busyId === note.id}
                    onClick={() => void markPreparing(note)}
                  >
                    <Bell size={14} /> Mark as Being Prepared
                  </button>
                )}
                <button
                  type="button"
                  className="button primary"
                  disabled={busyId === note.id}
                  onClick={() =>
                    setUploadingId(uploadingId === note.id ? "" : note.id)
                  }
                >
                  <FileUp size={15} /> Upload & Publish Notes
                </button>
              </div>
            )}

            {/* Simple Upload Form */}
            {uploadingId === note.id && canUpload && (
              <form
                className="form-stack"
                onSubmit={(e) => void publishNotes(e, note)}
              >
                <label>
                  Notes Content (locked until highest bidder pays)
                  <textarea
                    name="notesContent"
                    rows={5}
                    maxLength={24000}
                    placeholder="Write the complete topic notes here…"
                  />
                </label>
                <label>
                  Attach Notes File (optional · PDF, DOCX, TXT, Image)
                  <input
                    name="file"
                    type="file"
                    accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp"
                  />
                </label>
                <div className="segment-time-grid">
                  <label>
                    Starting Bid (৳ BDT)
                    <input
                      name="startingBid"
                      type="number"
                      min={10}
                      max={100000}
                      defaultValue={50}
                      required
                    />
                  </label>
                  <label>
                    Bidding Duration
                    <select name="biddingDurationMinutes" defaultValue="60">
                      <option value="2">2 minutes (Demo)</option>
                      <option value="15">15 minutes</option>
                      <option value="60">1 hour</option>
                      <option value="1440">24 hours</option>
                    </select>
                  </label>
                </div>
                <div className="controls">
                  <button
                    className="button primary"
                    disabled={busyId === note.id}
                  >
                    {busyId === note.id
                      ? "Publishing…"
                      : "Publish & Start Bidding"}
                  </button>
                  <button
                    type="button"
                    className="button outline"
                    onClick={() => setUploadingId("")}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {/* Published Bidding Status */}
            {note.status === "published" && (
              <div className="controls">
                <span>
                  <Gavel size={14} className="inline" /> Highest Bid:{" "}
                  <strong>৳{note.bid}</strong>
                  {note.bidderName ? ` (${note.bidderName})` : " (no bids yet)"}
                </span>
                {note.paid && (
                  <span>
                    <Check size={14} className="inline" /> Paid
                  </span>
                )}
                {note.biddingOpen && (
                  <button
                    type="button"
                    className="button outline"
                    disabled={busyId === note.id}
                    onClick={() => void closeBidding(note)}
                  >
                    <Clock3 size={14} /> End Bidding Now
                  </button>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
