import { useModerationController } from "./useModerationController";
import { TranscriptApiSettings } from "./TranscriptApiSettings";
import type { Props } from "../../app/page-props";

export function Admin({ session, notice }: Props) {
  const { info, action, reviewPayout } = useModerationController({
    session,
    notice,
  });
  if (session?.role !== "admin")
    return <div className="panel">An administrator account is required.</div>;
  return (
    <div className="page-stack">
      <div className="page-grid">
        {[
          ["Users", info?.users],
          ["Consultation sessions", info?.sessions],
          ["Credits in circulation (৳)", info?.credits],
          ["Active bids (৳)", info?.activeBids],
        ].map(([label, total]) => (
          <article className="panel" key={label}>
            <p>{label}</p>
            <h2>{total ?? "—"}</h2>
          </article>
        ))}
      </div>
      <TranscriptApiSettings key={session.token} token={session.token} />
      <section className="panel">
        <h2>Teacher approvals</h2>
        {info?.teachers.map((item) => (
          <div className="event" key={item.id}>
            <span>{item.name}</span>
            <button
              className="button primary"
              onClick={() => action("approve", item.id)}
            >
              Approve
            </button>
          </div>
        ))}
        {info?.teachers.length === 0 && <p>No pending approvals.</p>}
      </section>
      <section className="panel">
        <h2>Reported content</h2>
        {info?.reports.map((item) => (
          <div className="event" key={item.id}>
            <span>
              {item.title} · {item.kind}
            </span>
            <button
              className="button outline"
              onClick={() => action("dismiss", item.id)}
            >
              Dismiss
            </button>
            <button
              className="button primary"
              onClick={() => action("remove", item.id)}
            >
              Remove
            </button>
          </div>
        ))}
        {info?.reports.length === 0 && <p>No outstanding reports.</p>}
      </section>
      <section className="panel">
        <h2>Disputes</h2>
        {info?.disputes.map((item) => (
          <div className="event" key={item.id}>
            <span>{item.title}</span>
            <button
              className="button primary"
              onClick={() => action("resolve", item.id)}
            >
              Resolve
            </button>
          </div>
        ))}
        {info?.disputes.length === 0 && <p>No open disputes.</p>}
      </section>
      <section className="panel">
        <h2>Seller payouts</h2>
        {info?.payouts.map((item) => (
          <div className="event" key={item.id}>
            <span>
              {item.seller} · {item.destination} · ৳{item.amount} ·{" "}
              {item.status}
            </span>
            {item.status !== "paid" && (
              <button
                className="button primary"
                onClick={() => reviewPayout(item)}
              >
                {item.status === "requested"
                  ? "Approve payout"
                  : "Reconcile payout"}
              </button>
            )}
          </div>
        ))}
        {info?.payouts.length === 0 && <p>No payout requests.</p>}
      </section>
      <section className="panel">
        <h2>Tutor feedback</h2>
        {info?.feedback.map((item, i) => (
          <p key={i}>
            {item.teacher} · {item.author}: {item.message}
          </p>
        ))}
        {info?.feedback.length === 0 && <p>No feedback submitted.</p>}
      </section>
    </div>
  );
}
