import { useMarketplaceController } from "./useMarketplaceController";
import {
  ArrowRight,
  Award,
  Bell,
  Check,
  Clock3,
  CreditCard,
  Download,
  Gavel,
  Hand,
  LockKeyhole,
  Plus,
  Users,
} from "lucide-react";
import type { Props } from "../../app/page-props";
import { formatRemaining } from "./marketplace.model";

export function Marketplace({
  page,
  state,
  change,
  session,
  notice,
  navigate,
}: Props) {
  const {
    posting,
    setPosting,
    filter,
    setFilter,
    error,
    now,
    rows,
    submitRequest,
    toggleRequest,
    bidOnNote,
    openPaymentPage,
  } = useMarketplaceController({
    page,
    state,
    change,
    session,
    notice,
    navigate,
  });

  const isAuctionPage = page === "auction";

  return (
    <div className="page-stack">
      <div className="panel-heading">
        <p>
          {isAuctionPage
            ? "Bid on teacher-published notes before the timer ends. Only the highest bidder wins and can pay to unlock the notes."
            : "Request notes for any topic. Only teachers can upload notes, and only after 10 students request the same topic."}
        </p>
        {!isAuctionPage && (
          <button
            className="button primary"
            onClick={() => setPosting(!posting)}
          >
            <Plus size={15} /> Request topic notes
          </button>
        )}
      </div>

      <input
        aria-label="Search notes"
        placeholder="Search by subject or topic…"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />

      {error && <p role="alert">{error}</p>}

      {/* Feature 1: Simple Student Notes Request Form (Students cannot upload notes) */}
      {posting && !isAuctionPage && (
        <form className="panel form-stack" onSubmit={submitRequest}>
          <h2>Request Notes for a Topic</h2>
          <label>
            Subject
            <input
              name="subject"
              required
              maxLength={60}
              placeholder="e.g., Mathematics, Physics, Biology"
            />
          </label>
          <label>
            Topic Name
            <input
              name="title"
              required
              maxLength={120}
              placeholder="e.g., Kinematics and Velocity-Time Graphs"
            />
          </label>
          <label>
            Details (what should the teacher cover?)
            <textarea
              name="body"
              rows={3}
              required
              maxLength={4000}
              placeholder="Key formulas, worked examples, or exam topics needed."
            />
          </label>
          <div className="controls">
            <button className="button primary">Submit Request</button>
            <button
              type="button"
              className="button outline"
              onClick={() => setPosting(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {rows.map((note) => {
        const progressPct = Math.min(
          100,
          Math.round((note.requestCount / Math.max(1, note.threshold)) * 100),
        );
        const minNextBid = Math.max(note.startingBid || 1, note.bid + 1);
        const statusLabel =
          note.status === "published"
            ? note.paid
              ? "Unlocked"
              : note.biddingOpen
                ? "Published · Bidding Open"
                : "Bidding Ended"
            : note.status === "preparing"
              ? "Being Prepared"
              : note.thresholdReached
                ? "10+ Requests · Teacher Notified"
                : "Requested";

        return (
          <article className="panel note-card" key={note.id}>
            <div className="vote-column">
              <Users size={16} />
              <b>{note.requestCount}</b>
              <small>/ {note.threshold}</small>
            </div>

            <div className="page-stack">
              <div className="panel-heading">
                <div>
                  <p className="subject">
                    {note.subject.toUpperCase()}
                    {note.teacherName ? ` · Teacher: ${note.teacherName}` : ""}
                  </p>
                  <h2>{note.title}</h2>
                </div>
                <span className="week-pill">{statusLabel}</span>
              </div>

              <p>{note.body}</p>

              {/* FEATURE 1 VIEW: Notes Requests */}
              {!isAuctionPage && (
                <>
                  {note.status !== "published" ? (
                    <div className="page-stack">
                      <div className="controls">
                        <div className="bar flex-1 max-w-xs">
                          <span style={{ width: `${progressPct}%` }} />
                        </div>
                        <small>
                          {note.thresholdReached ? (
                            <>
                              <Bell size={13} className="inline" /> 10-student
                              threshold reached —{" "}
                              {note.status === "preparing"
                                ? "teacher is preparing these notes"
                                : "teacher notified to upload"}
                            </>
                          ) : (
                            `${note.threshold - note.requestCount} more needed before teacher can upload`
                          )}
                        </small>
                      </div>
                      <button
                        type="button"
                        className={
                          "button justify-self-start " +
                          (note.requestedByMe ? "outline" : "primary")
                        }
                        disabled={
                          note.status === "preparing" && note.requestedByMe
                        }
                        onClick={() => void toggleRequest(note)}
                      >
                        {note.requestedByMe ? (
                          <>
                            <Check size={15} /> Requested ({note.requestCount}/
                            {note.threshold})
                          </>
                        ) : (
                          <>
                            <Hand size={15} /> Request These Notes (
                            {note.requestCount}/{note.threshold})
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="button primary justify-self-start"
                      onClick={() => navigate("auction")}
                    >
                      <Gavel size={15} /> Go to Bidding{" "}
                      <ArrowRight size={15} />
                    </button>
                  )}
                </>
              )}

              {/* FEATURE 2 VIEW: Notes Bidding */}
              {isAuctionPage && note.status === "published" && (
                <div className="page-stack">
                  <div className="controls">
                    <span className="week-pill">
                      <Gavel size={13} />{" "}
                      {note.bid > 0
                        ? `Highest Bid: ৳${note.bid}${note.bidderName ? ` (${note.bidderName})` : ""}`
                        : `Starting Bid: ৳${note.startingBid}`}
                    </span>
                    <span className="week-pill">
                      <Clock3 size={13} />{" "}
                      {note.biddingOpen
                        ? formatRemaining(note.ends, now)
                        : "Bidding Ended"}
                    </span>
                  </div>

                  {note.biddingOpen && (
                    <form
                      className="controls"
                      onSubmit={(e) => void bidOnNote(e, note)}
                    >
                      <input
                        className="max-w-40"
                        name="bid"
                        aria-label="Bid amount in BDT"
                        type="number"
                        required
                        min={minNextBid}
                        step="1"
                        placeholder={`Min ৳${minNextBid}`}
                      />
                      <button className="button primary">
                        <Gavel size={15} />{" "}
                        {note.winning ? "Increase Bid" : "Place Bid"}
                      </button>
                      {note.winning && (
                        <small>You hold the highest bid!</small>
                      )}
                    </form>
                  )}

                  {note.biddingEnded && (
                    <>
                      {note.bid === 0 ? (
                        <p>Bidding ended with no bids placed.</p>
                      ) : note.winning && !note.paid ? (
                        <div className="controls">
                          <span>
                            <Award size={15} className="inline" />{" "}
                            <strong>You won at ৳{note.bid}!</strong> Pay to
                            unlock these notes.
                          </span>
                          <button
                            type="button"
                            className="button coral"
                            onClick={() => openPaymentPage(note)}
                          >
                            <CreditCard size={15} /> Pay Now{" "}
                            <ArrowRight size={15} />
                          </button>
                        </div>
                      ) : note.winning && note.paid ? (
                        <div className="panel form-stack">
                          <div className="panel-heading">
                            <strong>
                              <Check size={15} className="inline" /> Paid &
                              Unlocked
                            </strong>
                            <button
                              type="button"
                              className="button outline"
                              onClick={() => openPaymentPage(note)}
                            >
                              View Receipt
                            </button>
                          </div>
                          {note.notesContent && (
                            <p className="whitespace-pre-line">
                              {note.notesContent}
                            </p>
                          )}
                          {note.file && (
                            <a
                              className="button primary justify-self-start"
                              href={note.file}
                              download={note.filename || "notes"}
                            >
                              <Download size={15} />{" "}
                              {note.filename || "Download Notes"}
                            </a>
                          )}
                        </div>
                      ) : (
                        <p>
                          <LockKeyhole size={14} className="inline" /> Won by{" "}
                          <strong>{note.bidderName || "another student"}</strong>{" "}
                          (৳{note.bid}). Only the highest bidder can purchase
                          these notes.
                        </p>
                      )}
                    </>
                  )}

                  {!(note.winning && note.biddingEnded && note.paid) && (
                    <small>
                      <LockKeyhole size={13} className="inline" /> Notes unlock
                      only after the winning bidder completes payment.
                    </small>
                  )}
                </div>
              )}
            </div>
          </article>
        );
      })}

      {!rows.length && (
        <div className="panel">
          {isAuctionPage
            ? "No teacher-published notes are open for bidding yet."
            : "No notes requests yet. Click 'Request topic notes' to start one!"}
        </div>
      )}
    </div>
  );
}
