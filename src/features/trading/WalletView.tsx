import { useRef } from "react";
import type { Order, Wallet } from "./trading.model";
import {
  Feedback,
  MoneyField,
  Stats,
  Status,
  TradePanel,
  date,
  paisa,
  saveBlob,
  taka,
  trading,
  useTradingActions,
  useTradingData,
} from "./trading-ui";

type Movement = Wallet["movements"][number];
function receipt(entry: Movement | Order, sandbox: boolean) {
  const type =
    "kind" in entry
      ? entry.kind
      : entry.listing || entry.consultation
        ? "Direct checkout"
        : "Top-up";
  const lines = [
    sandbox ? "ShikkhaBridge sandbox receipt" : "ShikkhaBridge receipt",
    "Receipt " + entry.id,
    date(entry.created),
    type,
    taka(entry.amount),
    "kind" in entry
      ? "Reference " + entry.reference
      : [
          "Status " + entry.status,
          entry.providerTransaction &&
            "Gateway reference " + entry.providerTransaction,
        ]
          .filter(Boolean)
          .join("\n"),
  ];
  saveBlob(
    new Blob([lines.join("\n") + "\n"], { type: "text/plain;charset=utf-8" }),
    "shikkhabridge-" + entry.id + ".txt",
  );
}

export function WalletView({
  token,
  id,
  navigate,
}: {
  token: string;
  id: string;
  navigate: (page: string, id?: string) => void;
}) {
  const actions = useTradingActions(token);
  const result = useTradingData<Wallet>(token, "/wallet", actions.version);
  const data = result.data;
  const order = data?.orders.find((item) => item.id === id);
  const nonce = useRef<{ amount: number; key: string } | undefined>(undefined);
  return (
    <div className="page-stack">
      <TradePanel title="Wallet">
        {data?.sandbox && (
          <p className="trade-feedback">
            Sandbox mode. Payments and payouts use test funds.
          </p>
        )}
        <Feedback
          text={
            result.error ||
            actions.feedback ||
            (!data ? "Loading wallet…" : undefined)
          }
        />
        {data && (
          <>
            <Stats
              items={[
                ["Available", taka(data.available)],
                ["Bid holds", taka(data.held)],
                ["Purchase escrow", taka(data.escrow)],
                ["Withdrawal holds", taka(data.pendingWithdrawal)],
              ]}
            />
            <form
              className="trade-fields"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                void actions.run(async () => {
                  const amount = paisa(form.get("amount"))!;
                  if (nonce.current?.amount !== amount)
                    nonce.current = { amount, key: crypto.randomUUID() };
                  const payment = await trading<Order>(
                    token,
                    "/wallet/orders",
                    { amount, nonce: nonce.current.key },
                  );
                  nonce.current = undefined;
                  if (payment.checkoutUrl) location.assign(payment.checkoutUrl);
                  else navigate("wallet", payment.id);
                });
              }}
            >
              <MoneyField
                label="Top-up amount (৳)"
                name="amount"
                min={data.minTopUp / 100}
                required
              />
              <button className="button" disabled={actions.busy}>
                {data.sandbox ? "Create test payment" : "Continue to bKash"}
              </button>
            </form>
          </>
        )}
      </TradePanel>
      {id && (
        <TradePanel title="Payment status">
          {order ? (
            <>
              <p>
                <Status value={order.status} /> ·{" "}
                {order.listing || order.consultation
                  ? "Direct checkout"
                  : "Wallet top-up"}
              </p>
              <Stats
                items={[
                  ["Amount", taka(order.amount)],
                  ["Buyer platform fee", taka(0)],
                  ["Total", taka(order.amount)],
                ]}
              />
              <p className="trade-meta">Order {order.id}</p>
              {order.status === "pending" && (
                <p>Expires {date(order.expires)}</p>
              )}
              <div className="trade-actions">
                {order.status === "pending" && order.gateway === "sandbox" && (
                  <>
                    <button
                      className="button"
                      disabled={actions.busy}
                      onClick={() =>
                        void actions.post(
                          "/wallet/orders/" + order.id + "/demo/confirm",
                          {},
                          "Test payment confirmed.",
                        )
                      }
                    >
                      Confirm test payment
                    </button>
                    <button
                      className="button secondary"
                      disabled={actions.busy}
                      onClick={() =>
                        void actions.post(
                          "/wallet/orders/" + order.id + "/demo/cancel",
                          {},
                          "Test payment cancelled.",
                        )
                      }
                    >
                      Cancel test payment
                    </button>
                    <button
                      className="button secondary"
                      disabled={actions.busy}
                      onClick={() =>
                        void actions.post(
                          "/wallet/orders/" + order.id + "/demo/fail",
                          {},
                          "Test payment failed.",
                        )
                      }
                    >
                      Simulate failure
                    </button>
                  </>
                )}
                {order.status === "pending" && order.checkoutUrl && (
                  <a className="button" href={order.checkoutUrl}>
                    Open bKash checkout
                  </a>
                )}
                {order.status === "successful" && (
                  <button
                    className="button secondary"
                    onClick={() => receipt(order, Boolean(data?.sandbox))}
                  >
                    Download payment receipt
                  </button>
                )}
                {order.status === "successful" && order.consultation && (
                  <button
                    className="button secondary"
                    onClick={() => navigate("consultation")}
                  >
                    Open Tutor Chat
                  </button>
                )}
                {order.status === "successful" && order.listing && (
                  <button
                    className="button secondary"
                    onClick={() => navigate("purchases")}
                  >
                    My Purchases
                  </button>
                )}
              </div>
            </>
          ) : (
            data && <p>Payment could not be found in your recent orders.</p>
          )}
        </TradePanel>
      )}
      {data && (
        <>
          <TradePanel title="Payment orders">
            {data.orders.length === 0 && <p>No payment orders yet.</p>}
            <ul className="trade-list">
              {data.orders.map((item) => (
                <li key={item.id}>
                  <button
                    className="trade-link"
                    onClick={() => navigate("wallet", item.id)}
                  >
                    {item.listing || item.consultation
                      ? "Direct checkout"
                      : "Top-up"}{" "}
                    · {taka(item.amount)}
                  </button>{" "}
                  · <Status value={item.status} /> · {date(item.created)}
                </li>
              ))}
            </ul>
          </TradePanel>
          <TradePanel title="Earnings">
            <Stats
              items={[
                ["Settled sales", taka(data.earnings.sales)],
                ["Platform commission", taka(data.earnings.commission)],
                ["Pending escrow", taka(data.earnings.pending)],
                ["Available to withdraw", taka(data.available)],
              ]}
            />
          </TradePanel>
          {!!data.consultations.length && (
            <TradePanel title="Consultation payments">
              <ul className="trade-list">
                {data.consultations.map((item) => (
                  <li key={item.listing}>
                    <strong>{item.title}</strong> ·{" "}
                    {item.own ? "Booked" : "Hosted"} · {taka(item.amount)} ·{" "}
                    <Status value={item.status} />
                    {!!item.refunded && (
                      <p>Wallet refund {taka(item.refunded)}</p>
                    )}
                    {item.own &&
                      item.status === "escrow" &&
                      item.sessionEnds &&
                      new Date(item.sessionEnds) <= new Date() &&
                      new Date(item.releaseAt) > new Date() && (
                        <>
                          <button
                            className="button secondary"
                            disabled={actions.busy}
                            onClick={() =>
                              void actions.post(
                                "/purchases/" + item.listing + "/accept",
                                {},
                                "Consultation accepted.",
                              )
                            }
                          >
                            Accept session
                          </button>
                          <details>
                            <summary>
                              Report a problem with this session
                            </summary>
                            <form
                              className="trade-fields"
                              onSubmit={(event) => {
                                event.preventDefault();
                                void actions.post(
                                  "/purchases/" + item.listing + "/dispute",
                                  {
                                    reason: new FormData(
                                      event.currentTarget,
                                    ).get("reason"),
                                  },
                                  "Dispute submitted.",
                                );
                              }}
                            >
                              <label>
                                Reason
                                <textarea
                                  name="reason"
                                  maxLength={1500}
                                  required
                                />
                              </label>
                              <button
                                className="button"
                                disabled={actions.busy}
                              >
                                Open dispute
                              </button>
                            </form>
                          </details>
                        </>
                      )}
                  </li>
                ))}
              </ul>
            </TradePanel>
          )}
          <TradePanel title="Payouts">
            {data.methodLabel && <p>Saved destination {data.methodLabel}</p>}
            <form
              className="trade-fields"
              onSubmit={(event) => {
                event.preventDefault();
                const element = event.currentTarget,
                  form = new FormData(element);
                void actions
                  .post(
                    "/wallet/method",
                    {
                      channel: form.get("channel"),
                      destination: form.get("destination"),
                    },
                    "Payout destination saved.",
                  )
                  .then((saved) => {
                    if (saved) element.reset();
                  });
              }}
            >
              <label>
                Payout method
                <select name="channel">
                  <option>bKash</option>
                  <option>Nagad</option>
                  <option>Bank</option>
                </select>
              </label>
              <label>
                {data.sandbox
                  ? "Test destination number"
                  : "Destination number"}
                <input
                  name="destination"
                  inputMode="numeric"
                  pattern="[0-9]{6,32}"
                  maxLength={32}
                  required
                  autoComplete="off"
                />
              </label>
              <button className="button secondary" disabled={actions.busy}>
                Save payout method
              </button>
            </form>
            <form
              className="trade-fields"
              onSubmit={(event) => {
                event.preventDefault();
                void actions.post(
                  "/wallet/withdrawals",
                  {
                    amount: paisa(
                      new FormData(event.currentTarget).get("amount"),
                    ),
                  },
                  "Withdrawal requested.",
                );
              }}
            >
              <MoneyField
                label="Withdrawal amount (৳)"
                name="amount"
                min={data.minWithdrawal / 100}
                required
              />
              <button
                className="button"
                disabled={actions.busy || !data.methodLabel}
              >
                Request withdrawal
              </button>
            </form>
            <ul className="trade-list">
              {data.withdrawals.map((item) => (
                <li key={item.id}>
                  {taka(item.amount)} · {item.methodLabel} ·{" "}
                  <Status value={item.status} /> · {date(item.created)}{" "}
                  {item.reference && "· " + item.reference}
                </li>
              ))}
            </ul>
          </TradePanel>
          <TradePanel title="Transaction history">
            {data.movements.length === 0 && <p>No wallet transactions yet.</p>}
            <ul className="trade-list">
              {data.movements.map((item) => (
                <li key={item.id} className="trade-line">
                  <span>
                    {item.kind} · {date(item.created)} ·{" "}
                    <strong>
                      {item.amount > 0 ? "+" : ""}
                      {taka(item.amount)}
                    </strong>{" "}
                    · Posted
                  </span>
                  <button
                    className="button secondary"
                    onClick={() => receipt(item, data.sandbox)}
                  >
                    Download receipt
                  </button>
                </li>
              ))}
            </ul>
          </TradePanel>
        </>
      )}
    </div>
  );
}
