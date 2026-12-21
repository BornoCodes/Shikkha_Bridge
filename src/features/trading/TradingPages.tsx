import type { Props } from "../../app/page-props";
import { MyPurchases, MySales } from "./MyTrading";
import { NotesRequests } from "./NotesRequests";
import { TradeMarket } from "./TradeMarket";
import { RequestModeration, TradingModeration } from "./TradingModeration";
import { WalletView } from "./WalletView";
import type { Notice } from "./trading.model";
import {
  Feedback,
  date,
  useTradingActions,
  useTradingData,
} from "./trading-ui";
import "./trading.css";

function Notices({
  token,
  navigate,
}: {
  token: string;
  navigate: Props["navigate"];
}) {
  const actions = useTradingActions(token);
  const { data } = useTradingData<Notice[]>(
    token,
    "/notices",
    actions.version,
    7000,
  );
  const unread = data?.filter((item) => !item.read).length ?? 0;
  return (
    <details className="panel trade-notices">
      <summary>
        Marketplace notifications{unread > 0 && " (" + unread + " unread)"}
      </summary>
      <Feedback text={actions.feedback} />
      {data?.length ? (
        <>
          {!!unread && (
            <button
              className="button secondary"
              disabled={actions.busy}
              onClick={() =>
                void actions.post(
                  "/notices/read",
                  {},
                  "Notifications marked as read.",
                )
              }
            >
              Mark all as read
            </button>
          )}
          <ul className="trade-list">
            {data.map((item) => (
              <li key={item.id} className={item.read ? "" : "trade-unread"}>
                <button
                  className="trade-link"
                  onClick={() => navigate(item.target)}
                >
                  {item.message}
                </button>{" "}
                <span className="trade-meta">{date(item.created)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>No marketplace notifications yet.</p>
      )}
    </details>
  );
}

export function TradingPages({ page, lessonId, navigate, session }: Props) {
  if (!session)
    return (
      <section className="panel">
        <h2>Sign in to continue</h2>
        <p>Open the account menu to sign in as a student.</p>
      </section>
    );
  const token = session.token;
  if (page === "trade-admin") return <TradingModeration token={token} />;
  if (page === "request-admin")
    return <RequestModeration token={token} admin={session.role === "admin"} />;
  return (
    <div className="page-stack">
      <Notices token={token} navigate={navigate} />
      {page === "trade" && (
        <TradeMarket token={token} id={lessonId} navigate={navigate} />
      )}
      {page === "my-sales" && (
        <MySales token={token} requestId={lessonId} navigate={navigate} />
      )}
      {page === "purchases" && (
        <MyPurchases token={token} navigate={navigate} />
      )}
      {page === "requests" && (
        <NotesRequests token={token} navigate={navigate} />
      )}
      {page === "wallet" && (
        <WalletView token={token} id={lessonId} navigate={navigate} />
      )}
    </div>
  );
}
