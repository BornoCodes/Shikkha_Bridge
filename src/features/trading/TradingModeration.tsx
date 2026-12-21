import { useState } from "react";
import type { Attachment, Mod, RequestMod, Rules } from "./trading.model";
import {
  type Actions,
  Feedback,
  Stats,
  Status,
  TradePanel,
  date,
  paisa,
  savePdf,
  taka,
  trading,
  useTradingActions,
  useTradingData,
} from "./trading-ui";

const ruleFields = [
  ["commissionBps", "Commission (basis points)", 0, 5000],
  ["threshold", "Default request threshold", 1, 1000],
  ["collectionHours", "Collection window (hours)", 1, 720],
  ["submissionHours", "Submission window (hours)", 1, 240],
  ["increment", "Minimum increment (paisa)", 1, 100000],
  ["minTopUp", "Minimum top-up (paisa)", 1, 10000000],
  ["minWithdrawal", "Minimum withdrawal (paisa)", 1, 10000000],
  ["reviewHours", "Escrow review window (hours)", 1, 240],
] as const;

function RulesForm({ rules, actions }: { rules: Rules; actions: Actions }) {
  return (
    <TradePanel title="Marketplace and payment rules">
      <form
        className="trade-fields"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const values = Object.fromEntries(
            ruleFields.map(([key]) => [key, Number(form.get(key))]),
          );
          void actions.post(
            "/admin/rules",
            {
              ...values,
              joinersOnly: form.has("joinersOnly"),
              useAverageBudget: form.has("useAverageBudget"),
            },
            "Trading rules updated.",
          );
        }}
      >
        {ruleFields.map(([key, label, min, max]) => (
          <label key={key}>
            {label}
            <input
              name={key}
              type="number"
              min={min}
              max={max}
              required
              defaultValue={rules[key]}
            />
          </label>
        ))}
        <label className="trade-check">
          <input
            type="checkbox"
            name="joinersOnly"
            defaultChecked={rules.joinersOnly}
          />{" "}
          Demand auctions for joiners only
        </label>
        <label className="trade-check">
          <input
            type="checkbox"
            name="useAverageBudget"
            defaultChecked={rules.useAverageBudget}
          />{" "}
          Use the average stated budget for demand auctions
        </label>
        <button className="button" disabled={actions.busy}>
          Save rules
        </button>
      </form>
    </TradePanel>
  );
}

export function TradingModeration({ token }: { token: string }) {
  const actions = useTradingActions(token);
  const [filters, setFilters] = useState("");
  const [destination, setDestination] = useState<{
    id: string;
    value: string;
  }>();
  const result = useTradingData<Mod>(
    token,
    "/admin?" + filters,
    actions.version,
    10000,
  );
  const data = result.data;
  return (
    <div className="page-stack">
      <TradePanel title="Marketplace Moderation">
        <Feedback text={actions.feedback || result.error} />
        {data?.sandbox && (
          <p className="trade-feedback">
            Sandbox mode. Payout actions record test transactions.
          </p>
        )}
        {data?.listings.length === 0 && <p>No listings to review.</p>}
        <ul className="trade-list">
          {data?.listings.map((item) => (
            <li key={item.id}>
              <strong>{item.title}</strong> · {item.course} ·{" "}
              <Status
                value={
                  item.hidden
                    ? "Removed"
                    : item.approved && item.status === "pending"
                      ? "Approved for bidding"
                      : item.status
                }
              />
              <p>{item.description}</p>
              <p className="trade-meta">Seller account {item.seller}</p>
              {data.reports
                .filter((report) => report.listing === item.id)
                .map((report) => (
                  <p key={report.account}>Report · {report.reason}</p>
                ))}
              <div className="trade-actions">
                <button
                  className="button secondary"
                  disabled={actions.busy}
                  onClick={() =>
                    void actions.run(async () => {
                      const file = await trading<Attachment>(
                        token,
                        "/admin/listings/" + item.id + "/file",
                      );
                      savePdf(file.file, file.filename);
                    })
                  }
                >
                  Review full PDF
                </button>
                {item.status === "pending" && !item.approved && (
                  <button
                    className="button"
                    disabled={actions.busy}
                    onClick={() =>
                      void actions.post(
                        "/admin/listings/" + item.id + "/approve",
                        {},
                        "Listing approved.",
                      )
                    }
                  >
                    Approve
                  </button>
                )}
                {!item.hidden &&
                  ["pending", "live", "sold", "expired"].includes(
                    item.status,
                  ) && (
                    <button
                      className="button secondary"
                      disabled={actions.busy}
                      onClick={() =>
                        void actions.post(
                          "/admin/listings/" + item.id + "/remove",
                          {},
                          "Listing removed.",
                        )
                      }
                    >
                      Remove listing
                    </button>
                  )}
                {data.reports.some((report) => report.listing === item.id) && (
                  <button
                    className="button secondary"
                    disabled={actions.busy}
                    onClick={() =>
                      void actions.post(
                        "/admin/listings/" + item.id + "/dismiss-reports",
                      )
                    }
                  >
                    Dismiss reports
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
        <form
          className="trade-fields"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const id = String(form.get("seller")).trim();
            void actions.post("/admin/sellers/" + encodeURIComponent(id), {
              suspended: form.get("action") === "suspend",
            });
          }}
        >
          <label>
            Seller account ID
            <input name="seller" required maxLength={36} />
          </label>
          <label>
            Seller privileges
            <select name="action">
              <option value="suspend">Suspend</option>
              <option value="restore">Restore</option>
            </select>
          </label>
          <button className="button secondary" disabled={actions.busy}>
            Update seller privileges
          </button>
        </form>
      </TradePanel>
      {data?.rules && <RulesForm rules={data.rules} actions={actions} />}
      {data && (
        <>
          <TradePanel title="Payments & Payouts">
            <Stats
              items={[
                ["Purchase volume", taka(data.revenue.volume)],
                ["Commission earned", taka(data.revenue.commission)],
                ["Refunds", taka(data.revenue.refunds)],
                ["Pending payouts", taka(data.revenue.pending)],
              ]}
            />
            <form
              className="trade-fields"
              onSubmit={(event) => {
                event.preventDefault();
                const params = new URLSearchParams();
                new FormData(event.currentTarget).forEach((value, key) => {
                  if (value) params.set(key, String(value));
                });
                setFilters(params.toString());
              }}
            >
              <label>
                Account ID
                <input name="account" maxLength={36} />
              </label>
              <label>
                Status
                <select name="status">
                  <option value="">All</option>
                  {[
                    "pending",
                    "successful",
                    "failed",
                    "cancelled",
                    "expired",
                    "refunded",
                  ].map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </label>
              <label>
                Gateway
                <select name="gateway">
                  <option value="">All</option>
                  <option value="bkash">bKash</option>
                  <option value="sandbox">Sandbox</option>
                </select>
              </label>
              <label>
                From
                <input name="from" type="date" />
              </label>
              <label>
                Through
                <input name="to" type="date" />
              </label>
              <button className="button" disabled={actions.busy}>
                Filter payments
              </button>
            </form>
            <ul className="trade-list">
              {data.orders.map((item) => (
                <li key={item.id}>
                  <strong>{item.payer}</strong> · {taka(item.amount)} ·{" "}
                  {item.gateway} · <Status value={item.status} /> ·{" "}
                  {date(item.created)}
                  <p className="trade-meta">
                    Account {item.account}
                    {item.transaction && " · Transaction " + item.transaction}
                  </p>
                  {item.gatewayIssue && (
                    <p className="trade-feedback">{item.gatewayIssue}</p>
                  )}
                </li>
              ))}
            </ul>
          </TradePanel>
          <TradePanel title="Withdrawal requests">
            {data.withdrawals.length === 0 && <p>No withdrawals yet.</p>}
            <ul className="trade-list">
              {data.withdrawals.map((item) => (
                <li key={item.id}>
                  {taka(item.amount)} · {item.methodLabel} ·{" "}
                  <Status value={item.status} /> · {date(item.created)}
                  <p className="trade-meta">
                    Account {item.account}
                    {item.reference && " · Reference " + item.reference}
                  </p>
                  <div className="trade-actions">
                    {item.status === "requested" && (
                      <button
                        className="button"
                        disabled={actions.busy}
                        onClick={() =>
                          void actions.post(
                            "/admin/withdrawals/" + item.id + "/approved",
                          )
                        }
                      >
                        Approve
                      </button>
                    )}
                    {["requested", "approved"].includes(item.status) && (
                      <button
                        className="button secondary"
                        disabled={actions.busy}
                        onClick={() =>
                          void actions.post(
                            "/admin/withdrawals/" + item.id + "/rejected",
                            {},
                            "Withdrawal rejected. Funds returned.",
                          )
                        }
                      >
                        Reject and return funds
                      </button>
                    )}
                    {item.status === "approved" && !data.sandbox && (
                      <button
                        className="button secondary"
                        disabled={actions.busy}
                        onClick={() =>
                          void actions.run(async () => {
                            const response = await trading<{
                              destination: string;
                            }>(
                              token,
                              "/admin/withdrawals/" + item.id + "/destination",
                            );
                            setDestination({
                              id: item.id,
                              value: response.destination,
                            });
                          })
                        }
                      >
                        {destination?.id === item.id
                          ? "Refresh payout destination"
                          : "View payout destination"}
                      </button>
                    )}
                  </div>
                  {item.status === "approved" && (
                    <>
                      {destination?.id === item.id && (
                        <p>
                          {destination.value}{" "}
                          <button
                            className="trade-link"
                            onClick={() => setDestination(undefined)}
                          >
                            Hide
                          </button>
                        </p>
                      )}
                      <form
                        className="trade-fields"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void actions.post(
                            "/admin/withdrawals/" + item.id + "/paid",
                            {
                              reference: new FormData(event.currentTarget).get(
                                "reference",
                              ),
                            },
                            "Payout recorded.",
                          );
                        }}
                      >
                        <label>
                          {data.sandbox
                            ? "Test reference"
                            : "Completed transfer reference"}
                          <input required maxLength={160} name="reference" />
                        </label>
                        <button className="button" disabled={actions.busy}>
                          Mark paid
                        </button>
                      </form>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </TradePanel>
          <TradePanel title="Open disputes">
            {data.disputes.length === 0 && <p>No open disputes.</p>}
            <ul className="trade-list">
              {data.disputes.map((dispute) => (
                <li key={dispute.listing}>
                  <strong>{taka(dispute.amount)} held in escrow</strong>
                  <p>{dispute.dispute}</p>
                  {dispute.kind === "notes" && (
                    <div className="trade-actions">
                      <button
                        className="button secondary"
                        disabled={actions.busy}
                        onClick={() =>
                          void actions.run(async () => {
                            const file = await trading<Attachment>(
                              token,
                              "/admin/listings/" + dispute.listing + "/file",
                            );
                            savePdf(file.file, file.filename);
                          })
                        }
                      >
                        Review purchased PDF
                      </button>
                    </div>
                  )}
                  <form
                    className="trade-fields"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void actions.post(
                        "/admin/disputes/" + dispute.listing,
                        {
                          refund: paisa(
                            new FormData(event.currentTarget).get("refund"),
                          ),
                        },
                        "Dispute resolved.",
                      );
                    }}
                  >
                    <label>
                      Wallet refund (৳)
                      <input
                        name="refund"
                        type="number"
                        min="0"
                        max={dispute.amount / 100}
                        step=".01"
                        required
                      />
                    </label>
                    <button className="button" disabled={actions.busy}>
                      Resolve dispute
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </TradePanel>
        </>
      )}
    </div>
  );
}

export function RequestModeration({
  token,
  admin,
}: {
  token: string;
  admin: boolean;
}) {
  const actions = useTradingActions(token);
  const result = useTradingData<RequestMod>(
    token,
    "/request-moderation",
    actions.version,
    10000,
  );
  const data = result.data;
  const analytics = data?.analytics;
  return (
    <div className="page-stack">
      <TradePanel title="Request Moderation">
        <Feedback text={actions.feedback || result.error} />
        {analytics && (
          <>
            <Stats
              items={[
                ["Requests", analytics.count],
                [
                  "Fulfilled",
                  analytics.count
                    ? Math.round(
                        (analytics.fulfilled / analytics.count) * 100,
                      ) + "%"
                    : "0%",
                ],
                [
                  "Average time to threshold",
                  analytics.averageMinutes === null
                    ? "–"
                    : (analytics.averageMinutes / 60).toFixed(1) + " hours",
                ],
              ]}
            />
            {!!analytics.popular.length && (
              <>
                <h3>Most requested topics</h3>
                <ul className="trade-list">
                  {analytics.popular.map((item) => (
                    <li key={item.course + "-" + item.topic}>
                      {item.course} · {item.topic} · {item.members} joins
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
        <div className="trade-grid">
          {data?.requests.map((item) => (
            <article className="trade-card" key={item.id}>
              <h3>{item.topic}</h3>
              <p>
                {item.course} · {item.count}/{item.threshold} students ·{" "}
                <Status value={item.status} />
              </p>
              {item.important && <p>Important</p>}
              <p>{item.description}</p>
              <div className="trade-actions">
                {item.status === "collecting" && !item.important && (
                  <button
                    className="button secondary"
                    disabled={actions.busy}
                    onClick={() =>
                      void actions.post(
                        "/admin/requests/" + item.id + "/important",
                      )
                    }
                  >
                    Mark important
                  </button>
                )}
                {admin && !["removed", "fulfilled"].includes(item.status) && (
                  <button
                    className="button secondary"
                    disabled={actions.busy}
                    onClick={() =>
                      void actions.post(
                        "/admin/requests/" + item.id + "/remove",
                      )
                    }
                  >
                    Remove request
                  </button>
                )}
              </div>
              {admin && item.status === "collecting" && (
                <form
                  className="trade-fields"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void actions.post(
                      "/admin/requests/" + item.id + "/merge",
                      {
                        destination: new FormData(event.currentTarget).get(
                          "destination",
                        ),
                      },
                      "Requests merged.",
                    );
                  }}
                >
                  <label>
                    Merge into
                    <select name="destination" required defaultValue="">
                      <option value="" disabled>
                        Select an open request
                      </option>
                      {data.requests
                        .filter(
                          (other) =>
                            other.id !== item.id &&
                            other.status === "collecting",
                        )
                        .map((other) => (
                          <option key={other.id} value={other.id}>
                            {other.course} · {other.topic}
                          </option>
                        ))}
                    </select>
                  </label>
                  <button className="button secondary" disabled={actions.busy}>
                    Merge
                  </button>
                </form>
              )}
            </article>
          ))}
        </div>
        {data?.requests.length === 0 && <p>No requests yet.</p>}
      </TradePanel>
    </div>
  );
}
