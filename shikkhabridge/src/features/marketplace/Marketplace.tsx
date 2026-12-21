import { useMarketplaceController } from "./useMarketplaceController";
import { ArrowDown, ArrowUp, Flag, Plus } from "lucide-react";
import type { Props } from "../../app/page-props";

export function Marketplace({ page, state, change, session, notice }: Props) {
  const {
    posting,
    setPosting,
    filter,
    setFilter,
    expanded,
    setExpanded,
    error,
    submit,
    rows,
    castVote,
    bidOnNote,
    checkout,
    requestPayout,
    reportNote,
    submitDispute,
    submitComment,
  } = useMarketplaceController({ page, state, change, session, notice });
  return (
    <div className="page-stack">
      <div className="panel-heading">
        <p>
          {page === "auction"
            ? "Place a bid before the auction closes. The highest bidder can pay with bKash."
            : "Discuss peer notes and request the sets you’d like to see at auction. Auction opens at 10 requests."}
        </p>
        {page === "notes" && (
          <button
            className="button primary"
            onClick={() => setPosting(!posting)}
          >
            <Plus size={15} /> Post notes
          </button>
        )}
      </div>
      <input
        aria-label="Filter notes"
        placeholder="Filter by title or subject"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      {error && <p role="alert">{error}</p>}
      {posting && (
        <form className="panel form-stack" onSubmit={submit}>
          <label>
            Title
            <input name="title" required maxLength={120} />
          </label>
          <label>
            Subject
            <input name="subject" required maxLength={60} />
          </label>
          <label>
            Preview or description
            <textarea name="body" required maxLength={4000} />
          </label>
          <label>
            Attachment
            <input
              name="file"
              type="file"
              accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp"
            />
          </label>
          <button className="button primary">Publish notes</button>
        </form>
      )}
      {rows.map((note) => (
        <article className="panel note-card" key={note.id}>
          <div className="vote-column">
            {[1, -1].map((value, i) => {
              const vote = note.vote === value ? 0 : value;
              const Icon = i ? ArrowDown : ArrowUp;
              return (
                <div key={value} className="contents">
                  {i === 1 && <b>{note.votes}</b>}
                  <button
                    aria-pressed={note.vote === value}
                    aria-label={i ? "Downvote" : "Request notes"}
                    onClick={() => castVote(note, vote)}
                  >
                    <Icon size={17} />
                  </button>
                </div>
              );
            })}
          </div>
          <div>
            <p className="subject">
              {note.subject.toUpperCase()} · {note.author}
            </p>
            <h2>{note.title}</h2>
            <p>{note.body}</p>
            {note.file && (
              <a href={note.file} download={note.filename}>
                {note.filename || "Download attachment"}
              </a>
            )}
            {note.auction && page === "notes" && <p>Auction open</p>}
            {page === "auction" && (
              <>
                <p>
                  {note.paid
                    ? "Sold"
                    : note.ends && note.ends < Date.now()
                      ? "Auction ended"
                      : "Auction open"}{" "}
                  · Highest bid ৳{note.bid}
                  {note.ends
                    ? " · " + new Date(note.ends).toLocaleString()
                    : ""}
                </p>
                {!note.paid &&
                  (!note.ends || note.ends > Date.now()) &&
                  !note.owned && (
                    <form
                      className="controls"
                      onSubmit={(e) => bidOnNote(e, note)}
                    >
                      <input
                        className="max-w-36"
                        name="bid"
                        aria-label="Bid amount"
                        type="number"
                        required
                        min={note.bid + 1}
                        step="1"
                        placeholder="Amount in ৳"
                      />
                      <button className="button primary">Place bid</button>
                    </form>
                  )}
                {note.bid > 0 &&
                  (session &&
                  !note.paid &&
                  note.winning &&
                  note.ends &&
                  note.ends < Date.now() ? (
                    <button
                      className="button primary"
                      onClick={() => checkout(note)}
                    >
                      Pay with bKash
                    </button>
                  ) : !session ? (
                    <p>Demo auction · Sign in to use bKash checkout.</p>
                  ) : null)}
                {session &&
                  note.owned &&
                  note.paid &&
                  (note.payout ? (
                    <p>Payout status · {note.payout}</p>
                  ) : (
                    <form
                      className="controls"
                      onSubmit={(e) => requestPayout(e, note)}
                    >
                      <input
                        name="destination"
                        aria-label="Seller bKash wallet"
                        placeholder="Your bKash wallet number"
                        type="tel"
                        required
                      />
                      <button className="button outline">Request payout</button>
                    </form>
                  ))}
              </>
            )}
            <div className="controls">
              <button
                className="text-link"
                onClick={() => setExpanded(expanded === note.id ? "" : note.id)}
              >
                {note.comments.length} comments
              </button>
              {session &&
                page === "auction" &&
                (note.owned || note.winning) && (
                  <button
                    className="text-link"
                    onClick={() =>
                      setExpanded(
                        expanded === "dispute:" + note.id
                          ? ""
                          : "dispute:" + note.id,
                      )
                    }
                  >
                    Open dispute
                  </button>
                )}
              <button
                className="icon-btn"
                aria-label="Report notes"
                onClick={() => reportNote(note)}
              >
                <Flag size={15} />
              </button>
            </div>
            {expanded === "dispute:" + note.id && (
              <form
                className="controls"
                onSubmit={(e) => submitDispute(e, note)}
              >
                <input
                  aria-label="Dispute details"
                  name="message"
                  required
                  maxLength={1000}
                />
                <button className="button outline">Submit dispute</button>
              </form>
            )}
            {expanded === note.id && (
              <div className="page-stack">
                {note.comments.map((comment, index) => (
                  <p className="border-l-2 pl-3" key={index}>
                    {comment}
                  </p>
                ))}
                <form
                  className="controls"
                  onSubmit={(e) => submitComment(e, note)}
                >
                  <input
                    name="comment"
                    placeholder="Add a comment"
                    required
                    maxLength={1500}
                  />
                  <button className="button outline">Comment</button>
                </form>
              </div>
            )}
          </div>
        </article>
      ))}
      {!rows.length && (
        <div className="panel">
          No matching {page === "auction" ? "auctions" : "notes"}.
        </div>
      )}
    </div>
  );
}
