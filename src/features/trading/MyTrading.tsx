import type { FormEvent } from "react";
import type { Attachment, Demand, Purchase, Sales } from "./trading.model";
import {
  Feedback,
  MoneyField,
  Stats,
  Status,
  TradePanel,
  date,
  paisa,
  readFile,
  savePdf,
  taka,
  trading,
  useTradingActions,
  useTradingData,
} from "./trading-ui";

export function MySales({
  token,
  requestId,
  navigate,
}: {
  token: string;
  requestId: string;
  navigate: (page: string, id?: string) => void;
}) {
  const actions = useTradingActions(token);
  const result = useTradingData<Sales>(token, "/sales", actions.version);
  const request = useTradingData<Demand[]>(
    token,
    requestId ? "/requests?view=mine" : "",
    actions.version,
  ).data?.find((item) => item.id === requestId);
  const data = result.data;
  return (
    <div className="page-stack">
      <TradePanel title="My Notes for Sale">
        <Feedback text={actions.feedback || result.error} />
        {data && (
          <>
            <Stats
              items={[
                ["Settled sales", taka(data.totals.sales)],
                ["Commission", taka(data.totals.commission)],
                ["In escrow", taka(data.totals.escrow)],
                ["Available in wallet", taka(data.totals.available)],
              ]}
            />
            {!data.listings.length && <p>Your listings will appear here.</p>}
            <ul className="trade-list">
              {data.listings.map((item) => (
                <li key={item.id}>
                  <strong>{item.title}</strong> · {item.course} ·{" "}
                  {item.bidCount} bids ·{" "}
                  <Status
                    value={
                      item.approved && item.status === "pending"
                        ? "Approved for bidding"
                        : item.status
                    }
                  />
                  <div className="trade-actions">
                    {item.status === "live" && (
                      <button
                        className="button secondary"
                        onClick={() => navigate("trade", item.id)}
                      >
                        View listing
                      </button>
                    )}
                    {item.status === "draft" && (
                      <button
                        className="button"
                        disabled={actions.busy}
                        onClick={() =>
                          void actions.post("/sales/" + item.id + "/submit")
                        }
                      >
                        Submit for review
                      </button>
                    )}
                    {["draft", "pending", "live"].includes(item.status) &&
                      !item.bidCount && (
                        <button
                          className="button secondary"
                          disabled={actions.busy}
                          onClick={() =>
                            void actions.post(
                              "/sales/" + item.id + "/cancel",
                              {},
                              "Listing cancelled.",
                            )
                          }
                        >
                          Cancel listing
                        </button>
                      )}
                    {item.status === "expired" && (
                      <button
                        className="button secondary"
                        disabled={actions.busy}
                        onClick={() =>
                          void actions.post(
                            "/sales/" + item.id + "/relist",
                            {},
                            "Relisted for review.",
                          )
                        }
                      >
                        Relist for review
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </TradePanel>
      <TradePanel
        title={
          request ? "Submit notes for " + request.topic : "Create a listing"
        }
      >
        {requestId && !request && <p>Loading the claimed request…</p>}
        {(!requestId || request) && (
          <form
            className="trade-fields"
            key={requestId}
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              const formElement = event.currentTarget,
                form = new FormData(formElement);
              const draft =
                (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
                  "value",
                ) === "draft";
              void actions.run(
                async () => {
                  const [pdf, preview, thumbnail] = await Promise.all([
                    readFile(form.get("pdf"), 750000),
                    readFile(form.get("preview"), 170000),
                    readFile(form.get("thumbnail"), 45000),
                  ]);
                  const file = form.get("pdf") as File;
                  await trading(token, "/sales", {
                    requestId: requestId || undefined,
                    title: form.get("title"),
                    course: form.get("course"),
                    topic: form.get("topic"),
                    description: form.get("description"),
                    base: paisa(form.get("base")),
                    reserve: paisa(form.get("reserve")),
                    buyNow: paisa(form.get("buyNow")),
                    increment: paisa(form.get("increment")),
                    duration: Number(form.get("duration")),
                    pdf,
                    preview,
                    thumbnail,
                    filename: file.name,
                    draft,
                  });
                  formElement.reset();
                  if (requestId) navigate("my-sales");
                },
                draft ? "Draft saved." : "Listing submitted for review.",
              );
            }}
          >
            <label>
              Title
              <input name="title" required maxLength={120} />
            </label>
            <label>
              Course
              <input
                name="course"
                required
                maxLength={60}
                defaultValue={request?.course}
                readOnly={Boolean(request)}
              />
            </label>
            <label>
              Topic
              <input
                name="topic"
                required
                maxLength={90}
                defaultValue={request?.topic}
                readOnly={Boolean(request)}
              />
            </label>
            <label className="trade-wide">
              Description
              <textarea name="description" required maxLength={3000} />
            </label>
            <label>
              Full notes PDF (up to 750 KB)
              <input type="file" name="pdf" accept="application/pdf" required />
            </label>
            <label>
              Free preview PDF (up to 170 KB)
              <input type="file" name="preview" accept="application/pdf" />
            </label>
            <label>
              Thumbnail (up to 45 KB)
              <input
                type="file"
                name="thumbnail"
                accept="image/png,image/jpeg"
              />
            </label>
            <MoneyField label="Starting price (৳)" name="base" required />
            <MoneyField label="Reserve price (optional)" name="reserve" />
            <MoneyField label="Buy Now price (optional)" name="buyNow" />
            <MoneyField
              label="Minimum bid increment (৳)"
              name="increment"
              defaultValue={1}
              required
            />
            <label>
              Duration
              <select name="duration">
                <option value="24">24 hours</option>
                <option value="48">48 hours</option>
                <option value="168">7 days</option>
              </select>
            </label>
            <div className="trade-actions trade-wide">
              <button className="button" disabled={actions.busy} value="submit">
                Submit for review
              </button>
              <button
                className="button secondary"
                disabled={actions.busy}
                value="draft"
              >
                Save draft
              </button>
            </div>
          </form>
        )}
      </TradePanel>
      <TradePanel title="Sales history">
        {data?.orders.length ? (
          <ul className="trade-list">
            {data.orders.map((order) => (
              <li key={order.listing}>
                <strong>
                  {data.listings.find((item) => item.id === order.listing)
                    ?.title ?? "Notes purchase"}
                </strong>{" "}
                · {date(order.created)} · {taka(order.amount)} ·{" "}
                <Status value={order.status} />
                <p>
                  Commission {taka(order.commission)} · Refunded{" "}
                  {taka(order.refunded)}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p>No sales yet.</p>
        )}
      </TradePanel>
    </div>
  );
}

export function MyPurchases({
  token,
  navigate,
}: {
  token: string;
  navigate: (page: string) => void;
}) {
  const actions = useTradingActions(token);
  const result = useTradingData<Purchase[]>(
    token,
    "/purchases",
    actions.version,
  );
  return (
    <TradePanel title="My Purchases">
      <Feedback text={actions.feedback || result.error} />
      {result.data?.length === 0 && (
        <>
          <p>Your purchased notes will appear here.</p>
          <button
            className="button secondary"
            onClick={() => navigate("auction")}
          >
            Browse auctions
          </button>
        </>
      )}
      <div className="trade-grid">
        {result.data?.map((order) => (
          <article className="trade-card" key={order.listing}>
            <h3>{order.item?.title ?? "Purchased notes"}</h3>
            <p>
              {order.item?.course} · {taka(order.amount)} ·{" "}
              <Status value={order.status} />
            </p>
            {order.refunded > 0 && <p>Wallet refund {taka(order.refunded)}</p>}
            <div className="trade-actions">
              {order.status !== "refunded" && (
                <button
                  className="button"
                  disabled={actions.busy}
                  onClick={() =>
                    void actions.run(async () => {
                      const file = await trading<Attachment>(
                        token,
                        "/purchases/" + order.listing + "/file",
                      );
                      savePdf(file.file, file.filename);
                    })
                  }
                >
                  Download PDF
                </button>
              )}
              {order.status === "escrow" && (
                <button
                  className="button secondary"
                  disabled={actions.busy}
                  onClick={() =>
                    void actions.post(
                      "/purchases/" + order.listing + "/accept",
                      {},
                      "Purchase accepted. Funds released to the seller.",
                    )
                  }
                >
                  Accept notes
                </button>
              )}
            </div>
            {order.status === "escrow" && (
              <details>
                <summary>Open a dispute</summary>
                <p>Review deadline {date(order.releaseAt)}</p>
                <form
                  className="trade-fields"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void actions.post(
                      "/purchases/" + order.listing + "/dispute",
                      {
                        reason: new FormData(event.currentTarget).get("reason"),
                      },
                      "Dispute submitted. Funds remain in escrow.",
                    );
                  }}
                >
                  <label>
                    Describe the problem
                    <textarea name="reason" required maxLength={1500} />
                  </label>
                  <button className="button secondary" disabled={actions.busy}>
                    Send dispute
                  </button>
                </form>
              </details>
            )}
            {order.status === "disputed" && <p>{order.dispute}</p>}
            {order.status === "released" &&
              (order.rating === null ? (
                <details>
                  <summary>Review notes and seller</summary>
                  <form
                    className="trade-fields"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const form = new FormData(event.currentTarget);
                      void actions.post(
                        "/purchases/" + order.listing + "/review",
                        {
                          rating: Number(form.get("rating")),
                          review: form.get("review"),
                        },
                        "Review published.",
                      );
                    }}
                  >
                    <label>
                      Rating
                      <select name="rating" defaultValue="5">
                        {[5, 4, 3, 2, 1].map((rating) => (
                          <option key={rating} value={rating}>
                            {rating} / 5
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Review
                      <textarea name="review" required maxLength={1200} />
                    </label>
                    <button
                      className="button secondary"
                      disabled={actions.busy}
                    >
                      Publish review
                    </button>
                  </form>
                </details>
              ) : (
                <p>
                  Your review · ★ {order.rating}/5 · {order.review}
                </p>
              ))}
          </article>
        ))}
      </div>
    </TradePanel>
  );
}
