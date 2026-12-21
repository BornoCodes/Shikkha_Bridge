import { useState } from "react";
import { taka } from "../trading/trading-ui";
import { useTutorChatController } from "./useTutorChatController";
import { useTutorWorkspaceController } from "./useTutorWorkspaceController";
import { ArrowLeft, ExternalLink, MessageCircle, Send } from "lucide-react";

export function TutorWorkspace({
  session,
  navigate,
}: {
  session: { token: string; role: string } | null;
  navigate: (page: string, id?: string) => void;
}) {
  if (!session)
    return (
      <section className="panel">
        <h2>Chat with a tutor</h2>
        <p>
          Sign in to message an approved tutor, see your conversations, and open
          shared Google Meet links.
        </p>
      </section>
    );
  return <Workspace session={session} navigate={navigate} />;
}

function Workspace({
  session,
  navigate,
}: {
  session: { token: string; role: string };
  navigate: (page: string, id?: string) => void;
}) {
  const [paymentSlot, setPaymentSlot] = useState("");
  const {
    directory,
    slots,
    room,
    setRoom,
    notice,
    busy,
    open,
    offerConsultation,
    bookConsultation,
    directCheckout,
  } = useTutorWorkspaceController({ session, navigate });
  if (room)
    return (
      <Chat
        key={room}
        id={room}
        token={session.token}
        close={() => setRoom("")}
      />
    );
  return (
    <div className="page-stack">
      {notice && <p role="alert">{notice}</p>}
      <div className="page-grid">
        <section className="panel">
          <h2>Conversations</h2>
          {!directory.chats.length && (
            <p>
              {session.role === "teacher"
                ? "Student conversations will appear here."
                : "Choose a tutor to start a conversation."}
            </p>
          )}
          {directory.chats.map((chat) => (
            <div className="event" key={chat.id}>
              <b>{chat.name}</b>
              <button
                className="button outline"
                onClick={() => setRoom(chat.id)}
              >
                <MessageCircle size={16} /> Open chat
              </button>
            </div>
          ))}
        </section>
        {session.role === "student" && (
          <section className="panel">
            <h2>Find a tutor</h2>
            {!directory.tutors.length && (
              <p>Approved tutors will appear here.</p>
            )}
            {directory.tutors.map((tutor) => (
              <div className="event" key={tutor.id}>
                <b>{tutor.name}</b>
                <button
                  className="button outline"
                  disabled={busy}
                  onClick={() => open({ tutor: tutor.id })}
                >
                  Message {tutor.name}
                </button>
                <button type="button" className="text-link" onClick={()=>navigate("tutor-reviews",tutor.id)}>Tutor ratings</button>
              </div>
            ))}
          </section>
        )}
      </div>
      {session.role === "teacher" && (
        <section className="panel">
          <h2>Offer a consultation</h2>
          <form className="form-stack" onSubmit={offerConsultation}>
            <label>
              Topic
              <input name="topic" maxLength={120} required />
            </label>
            <label>
              Start time in your timezone
              <input type="datetime-local" name="starts" required />
            </label>
            <label>
              Duration
              <select name="minutes" defaultValue="30">
                {[15, 30, 45, 60].map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} minutes
                  </option>
                ))}
              </select>
            </label>
            <label>
              Consultation price (৳)
              <input
                name="price"
                type="number"
                min="0"
                max="100000"
                step=".01"
                defaultValue="0"
              />
            </label>
            <button className="button primary" disabled={busy}>
              Publish slot
            </button>
          </form>
        </section>
      )}
      <section className="panel">
        <h2>Consultation slots</h2>
        <p>Use the chat to arrange a Google Meet with your tutor.</p>
        {!slots.length && <p>No upcoming slots.</p>}
        {slots.map((slot) => (
          <div className="event" key={slot.id}>
            <span>
              <b>{slot.topic}</b>
              <small>
                {slot.tutor} · {new Date(slot.starts).toLocaleString()} –{" "}
                {new Date(slot.ends).toLocaleTimeString()} ·{" "}
                {slot.price ? taka(slot.price) : "Free"}
              </small>
            </span>
            {slot.mine && slot.booked ? (
              <button
                className="button outline"
                disabled={busy}
                onClick={() => open({ slot: slot.id })}
              >
                Open chat
              </button>
            ) : !slot.mine && session.role === "student" ? (
              slot.price ? (
                paymentSlot === slot.id ? (
                  <div className="controls">
                    <p>
                      Consultation {taka(slot.price)} · Buyer platform fee ৳0.00
                      · Total {taka(slot.price)}
                    </p>
                    <button
                      className="button primary"
                      disabled={busy}
                      onClick={() => void bookConsultation(slot)}
                    >
                      Pay with wallet
                    </button>
                    <button
                      className="button outline"
                      disabled={busy}
                      onClick={() => void directCheckout(slot)}
                    >
                      Direct checkout
                    </button>
                    <button
                      className="text-link"
                      onClick={() => setPaymentSlot("")}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    className="button outline"
                    disabled={busy}
                    onClick={() => setPaymentSlot(slot.id)}
                  >
                    Review and book
                  </button>
                )
              ) : (
                <button
                  className="button outline"
                  disabled={busy}
                  onClick={() => void bookConsultation(slot)}
                >
                  Book slot
                </button>
              )
            ) : (
              <span>Awaiting booking</span>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}

function Chat({
  id,
  token,
  close,
}: {
  id: string;
  token: string;
  close: () => void;
}) {
  const {
    details,
    messages,
    draft,
    setDraft,
    meetDraft,
    setMeetDraft,
    more,
    notice,
    sending,
    saving,
    paging,
    scroll,
    older,
    saveMeeting,
    trackScroll,
    sendMessage,
  } = useTutorChatController({ id, token });
  return (
    <div className="page-stack">
      <button className="text-link justify-self-start" onClick={close}>
        <ArrowLeft size={15} /> Back to conversations
      </button>
      <section className="panel page-stack">
        <div className="panel-heading">
          <h2>{details?.name || "Conversation"}</h2>
          {details?.meetUrl && (
            <a
              className="button outline"
              href={details.meetUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open Google Meet <ExternalLink size={15} />
            </a>
          )}
        </div>
        {details?.host && (
          <form className="controls" onSubmit={saveMeeting}>
            <label className="grow">
              Google Meet link
              <input
                type="url"
                placeholder="https://meet.google.com/abc-defg-hij"
                value={meetDraft ?? details.meetUrl ?? ""}
                onChange={(event) => setMeetDraft(event.target.value)}
              />
            </label>
            <button className="button outline" disabled={saving}>
              Save link
            </button>
          </form>
        )}
        <div
          className="chat-history"
          ref={scroll}
          role="log"
          aria-label="Chat messages"
          onScroll={trackScroll}
        >
          {more && (
            <button className="text-link" disabled={paging} onClick={older}>
              Load earlier messages
            </button>
          )}
          {!messages.length && (
            <p>
              {details
                ? "No messages yet. Start the conversation below."
                : "Loading conversation…"}
            </p>
          )}
          {messages.map((message) => (
            <article
              className={"chat-message " + (message.mine ? "own" : "")}
              key={message.id}
            >
              <b>{message.mine ? "You" : details?.name}</b>
              <p>{message.body}</p>
              <time dateTime={message.sent}>
                {new Date(message.sent).toLocaleString([], {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </time>
            </article>
          ))}
        </div>
        {notice && <p role="alert">{notice}</p>}
        <form className="form-stack" onSubmit={sendMessage}>
          <label>
            Message
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={2000}
              rows={2}
              required
            />
          </label>
          <button
            className="button primary justify-self-start"
            disabled={!details || sending || !draft.trim()}
          >
            <Send size={15} /> Send
          </button>
        </form>
      </section>
    </div>
  );
}
