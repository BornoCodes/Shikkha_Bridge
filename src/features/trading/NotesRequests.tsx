import { useRef, useState } from "react";
import type { Demand } from "./trading.model";
import {
  Feedback,
  MoneyField,
  Status,
  TradePanel,
  date,
  paisa,
  taka,
  trading,
  useTradingActions,
  useTradingData,
} from "./trading-ui";

type Similar = Pick<Demand, "id" | "course" | "topic">;
export function NotesRequests({
  token,
  navigate,
}: {
  token: string;
  navigate: (page: string, id?: string) => void;
}) {
  const [view, setView] = useState("all");
  const [similar, setSimilar] = useState<Similar[]>([]);
  const actions = useTradingActions(token);
  const requestForm = useRef<HTMLFormElement>(null);
  const result = useTradingData<Demand[]>(
    token,
    "/requests?view=" + view,
    actions.version,
  );
  return (
    <div className="page-stack">
      <TradePanel title="Notes Requests">
        <div className="trade-actions">
          {[
            ["all", "Browse requests"],
            ["board", "Demand Board"],
            ["mine", "My Requests"],
          ].map(([key, label]) => (
            <button
              key={key}
              className={view === key ? "button" : "button secondary"}
              onClick={() => setView(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <Feedback text={actions.feedback || result.error} />
        {result.data?.length === 0 && <p>No requests in this view yet.</p>}
        <div className="trade-grid">
          {result.data?.map((item) => (
            <article className="trade-card" key={item.id}>
              <p className="trade-meta">
                {item.course}
                {item.important ? " · Important" : ""}
              </p>
              <h3>{item.topic}</h3>
              <p>{item.description}</p>
              <p>
                <Status value={item.status} /> · {item.count}/{item.threshold}{" "}
                students
              </p>
              <progress
                max={item.threshold}
                value={Math.min(item.count, item.threshold)}
                aria-label="Request progress"
              />
              <p>
                Average budget{" "}
                {item.average === null ? "unspecified" : taka(item.average)}
                {["collecting", "threshold", "bidding"].includes(item.status) &&
                  " · Deadline " + date(item.deadline)}
              </p>
              {item.joined && <p>Joined</p>}
              {["collecting", "threshold"].includes(item.status) &&
                !item.joined && (
                  <form
                    className="trade-fields"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const budget = paisa(
                        new FormData(event.currentTarget).get("budget"),
                      );
                      void actions.post(
                        "/requests/" + item.id + "/join",
                        { budget },
                        "You joined this request.",
                      );
                    }}
                  >
                    <MoneyField label="Your budget (optional)" name="budget" />
                    <button
                      className="button secondary"
                      disabled={actions.busy}
                    >
                      Join request
                    </button>
                  </form>
                )}
              <div className="trade-actions">
                {item.status === "threshold" &&
                  (item.claimed ? (
                    <button
                      className="button"
                      onClick={() => navigate("my-sales", item.id)}
                    >
                      Submit notes
                    </button>
                  ) : (
                    <button
                      className="button secondary"
                      disabled={actions.busy}
                      onClick={() =>
                        void actions.post(
                          "/requests/" + item.id + "/claim",
                          {},
                          "Request claimed. You can now submit notes.",
                        )
                      }
                    >
                      Claim as seller
                    </button>
                  ))}
                {item.own && item.status === "expired" && (
                  <button
                    className="button secondary"
                    disabled={actions.busy}
                    onClick={() =>
                      void actions.post("/requests/" + item.id + "/renew")
                    }
                  >
                    Renew request
                  </button>
                )}
              </div>
              {item.listings.map((listing) => (
                <button
                  key={listing.id}
                  className="trade-link"
                  onClick={() => navigate("trade", listing.id)}
                >
                  {listing.title}
                </button>
              ))}
            </article>
          ))}
        </div>
      </TradePanel>
      <TradePanel title="Request notes">
        <form
          ref={requestForm}
          className="trade-fields"
          onChange={() => {
            if (similar.length) setSimilar([]);
          }}
          onSubmit={(event) => {
            event.preventDefault();
            const element = event.currentTarget,
              form = new FormData(element);
            const confirmDifferent =
              (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
                "value",
              ) === "different";
            void actions.run(async () => {
              const result = await trading<{
                id?: string;
                similar?: Similar[];
              }>(token, "/requests", {
                course: form.get("course"),
                topic: form.get("topic"),
                description: form.get("description"),
                budget: paisa(form.get("budget")),
                confirmDifferent,
              });
              setSimilar(result.similar ?? []);
              if (result.id) {
                element.reset();
                setView("mine");
              }
            });
          }}
        >
          <label>
            Course
            <input name="course" required maxLength={60} />
          </label>
          <label>
            Topic
            <input name="topic" required maxLength={90} />
          </label>
          <MoneyField label="Your budget (optional)" name="budget" />
          <label className="trade-wide">
            What notes do you need?
            <textarea name="description" required maxLength={2500} />
          </label>
          <button className="button" disabled={actions.busy}>
            Check and create request
          </button>
          {similar.length > 0 && (
            <div className="trade-wide">
              <h3>Similar requests</h3>
              <ul className="trade-list">
                {similar.map((item) => (
                  <li key={item.id}>
                    {item.course} · {item.topic}{" "}
                    <button
                      type="button"
                      className="button secondary"
                      disabled={actions.busy}
                      onClick={() => {
                        const form = requestForm.current;
                        void actions
                          .post(
                            "/requests/" + item.id + "/join",
                            {
                              budget: form
                                ? paisa(new FormData(form).get("budget"))
                                : undefined,
                            },
                            "You joined the existing request.",
                          )
                          .then((result) => {
                            if (result) {
                              setSimilar([]);
                              setView("mine");
                            }
                          });
                      }}
                    >
                      Join this request
                    </button>
                  </li>
                ))}
              </ul>
              <button
                className="button secondary"
                value="different"
                disabled={actions.busy}
              >
                Create a different request
              </button>
            </div>
          )}
        </form>
      </TradePanel>
    </div>
  );
}
