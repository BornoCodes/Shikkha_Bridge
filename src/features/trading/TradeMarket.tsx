import { useRef, useState } from "react";
import type { Order, Sale, SaleDetail } from "./trading.model";
import {
  Countdown,
  Feedback,
  MoneyField,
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

type MarketProps = {
  token: string;
  id: string;
  navigate: (page: string, id?: string) => void;
};

function SaleCard({ item, open }: { item: Sale; open: () => void }) {
  return (
    <article className="trade-card">
      {item.thumbnail && (
        <img className="trade-thumb" src={item.thumbnail} alt="" />
      )}
      <p className="trade-meta">
        {item.course} · {item.topic}
      </p>
      <h3>
        <button type="button" className="trade-link" onClick={open}>
          {item.title}
        </button>
      </h3>
      <p>
        {item.seller}
        {item.sellerRating !== null &&
          ` · ★ ${item.sellerRating.toFixed(1)}`}{" "}
        {item.verified && <span className="trade-status">Verified Seller</span>}
      </p>
      <p>
        <strong>{taka(item.price)}</strong> · {item.bidCount} bids
      </p>
      <p>
        <Countdown ends={item.ends} />
      </p>
    </article>
  );
}

export function TradeMarket({ token, id, navigate }: MarketProps) {
  return id ? (
    <ListingDetails key={id} token={token} id={id} navigate={navigate} />
  ) : (
    <MarketplaceGrid token={token} navigate={navigate} />
  );
}

function MarketplaceGrid({ token, navigate }: Omit<MarketProps, "id">) {
  const [query, setQuery] = useState("");
  const [watch, setWatch] = useState(false);
  const result = useTradingData<Sale[]>(
    token,
    "/market?" + query + "&watch=" + watch,
  );
  return (
    <TradePanel title="Notes Auctions">
      <div className="trade-actions">
        <button
          className={watch ? "button secondary" : "button"}
          onClick={() => setWatch(false)}
        >
          All auctions
        </button>
        <button
          className={watch ? "button" : "button secondary"}
          onClick={() => setWatch(true)}
        >
          Watchlist
        </button>
        <button
          className="button secondary"
          onClick={() => navigate("my-sales")}
        >
          Sell notes
        </button>
      </div>
      <form
        className="trade-fields"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget),
            filters = new URLSearchParams();
          for (const key of ["q", "course", "topic", "rating", "sort"])
            filters.set(key, String(form.get(key) ?? ""));
          for (const key of ["min", "max"]) {
            const value = paisa(form.get(key));
            if (value !== undefined) filters.set(key, String(value));
          }
          if (form.has("soon")) filters.set("soon", "true");
          setQuery(filters.toString());
        }}
      >
        <label>
          Search
          <input name="q" maxLength={120} />
        </label>
        <label>
          Course
          <input name="course" maxLength={60} />
        </label>
        <label>
          Topic
          <input name="topic" maxLength={90} />
        </label>
        <MoneyField label="Minimum price (৳)" name="min" />
        <MoneyField label="Maximum price (৳)" name="max" />
        <label>
          Seller rating
          <select name="rating">
            <option value="">Any rating</option>
            <option value="3">3 stars and up</option>
            <option value="4">4 stars and up</option>
            <option value="5">5 stars</option>
          </select>
        </label>
        <label>
          Sort by
          <select name="sort">
            <option value="ending">Ending soonest</option>
            <option value="highest">Highest bid</option>
            <option value="newest">Newest</option>
            <option value="popular">Most bids</option>
          </select>
        </label>
        <label className="trade-check">
          <input name="soon" type="checkbox" /> Ending in 24 hours
        </label>
        <button className="button" type="submit">
          Apply filters
        </button>
      </form>
      <Feedback text={result.error} />
      {result.data ? (
        result.data.length ? (
          <div className="trade-grid">
            {result.data.map((item) => (
              <SaleCard
                key={item.id}
                item={item}
                open={() => navigate("trade", item.id)}
              />
            ))}
          </div>
        ) : (
          <p>
            {watch
              ? "Your watchlist has no live listings."
              : "No live auctions match your filters."}
          </p>
        )
      ) : (
        !result.error && <p>Loading auctions…</p>
      )}
    </TradePanel>
  );
}

function ListingDetails({ token, id, navigate }: MarketProps) {
  const actions = useTradingActions(token);
  const { data: item, error } = useTradingData<SaleDetail>(
    token,
    "/market/" + id,
    actions.version,
    2500,
  );
  const [checkout, setCheckout] = useState(false);
  const nonce = useRef("");
  if (!item)
    return (
      <TradePanel title="Notes listing">
        <button className="button secondary" onClick={() => navigate("trade")}>
          Back to auctions
        </button>
        <Feedback text={error ?? "Loading listing…"} />
      </TradePanel>
    );
  const open =
    item.status === "live" && new Date(item.ends).getTime() > Date.now();
  return (
    <TradePanel title={item.title}>
      <div className="trade-actions">
        <button className="button secondary" onClick={() => navigate("trade")}>
          Back to auctions
        </button>
        {item.preview && (
          <button
            className="button secondary"
            onClick={() => savePdf(item.preview!, item.title + " preview.pdf")}
          >
            Download free preview
          </button>
        )}
        {(open || item.watching) && (
          <button
            className="button secondary"
            disabled={actions.busy}
            onClick={() =>
              void actions.post(
                "/market/" + id + "/watch",
                { enabled: !item.watching },
                item.watching
                  ? "Removed from watchlist."
                  : "Added to watchlist.",
              )
            }
          >
            {item.watching ? "Remove from watchlist" : "Watch auction"}
          </button>
        )}
      </div>
      <p className="trade-meta">
        {item.course} · {item.topic} · {item.seller}{" "}
        {item.verified && <strong>Verified Seller</strong>}
      </p>
      <p>{item.description}</p>
      <p>
        <Status value={item.status} /> {open && <Countdown ends={item.ends} />}{" "}
        · <strong>{taka(item.price)}</strong> · {item.bidCount} bids
      </p>
      {item.leading && open && <p>You are the highest bidder.</p>}
      {open && item.own && <p>This is your listing.</p>}
      {open && !item.canBidOnRequest && (
        <button
          className="button secondary"
          onClick={() => navigate("requests")}
        >
          Find and join the notes request
        </button>
      )}
      <Feedback text={error || actions.feedback} />
      {open && !item.own && item.canBidOnRequest && (
        <>
          <form
            className="trade-fields"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              void actions.run(async () => {
                const result = await trading<{
                  leading: boolean;
                  price: number;
                }>(token, "/market/" + id + "/bid", {
                  amount: paisa(form.get("amount")),
                  maximum: paisa(form.get("maximum")),
                });
                return result;
              }, "Bid recorded. The current price is updated below.");
            }}
          >
            <MoneyField
              label={"Bid (minimum " + taka(item.minimum) + ")"}
              name="amount"
              min={item.minimum / 100}
              required
            />
            <MoneyField
              label="Maximum automatic bid (optional)"
              name="maximum"
            />
            <button className="button" disabled={actions.busy}>
              Place bid
            </button>
          </form>
          {item.buyNow !== null && (
            <div className="trade-actions">
              <button
                className="button secondary"
                onClick={() => setCheckout(!checkout)}
              >
                {checkout ? "Hide checkout" : "Buy Now · " + taka(item.buyNow)}
              </button>
              <button
                className="button secondary"
                onClick={() => navigate("wallet")}
              >
                Open wallet
              </button>
            </div>
          )}
          {checkout && item.buyNow !== null && (
            <section className="trade-card">
              <h3>Confirm purchase</h3>
              <p>
                {item.title} · Price {taka(item.buyNow)} · Buyer platform fee
                ৳0.00 · Total {taka(item.buyNow)}
              </p>
              <div className="trade-actions">
                <button
                  className="button"
                  disabled={actions.busy}
                  onClick={() =>
                    void actions.run(async () => {
                      await trading(token, "/market/" + id + "/buy", {});
                      navigate("purchases");
                    })
                  }
                >
                  Pay with wallet
                </button>
                <button
                  className="button secondary"
                  disabled={actions.busy}
                  onClick={() =>
                    void actions.run(async () => {
                      nonce.current ||= crypto.randomUUID();
                      const order = await trading<Order>(
                        token,
                        "/wallet/orders",
                        { listing: id, nonce: nonce.current },
                      );
                      nonce.current = "";
                      if (order.checkoutUrl) location.assign(order.checkoutUrl);
                      else navigate("wallet", order.id);
                    })
                  }
                >
                  Direct checkout
                </button>
              </div>
            </section>
          )}
        </>
      )}
      <h3>Bid history</h3>
      {item.bids.length ? (
        <ul className="trade-list">
          {item.bids.map((bid, index) => (
            <li key={index}>
              <strong>{bid.bidder}</strong> · {taka(bid.amount)}{" "}
              {Boolean(bid.automatic) && "· Auto-bid"} · {date(bid.created)}
            </li>
          ))}
        </ul>
      ) : (
        <p>No bids yet.</p>
      )}
      {!!item.reviews.length && (
        <>
          <h3>Seller reviews</h3>
          <ul className="trade-list">
            {item.reviews.map((review, index) => (
              <li key={index}>
                ★ {review.rating}/5 · {review.review}
              </li>
            ))}
          </ul>
        </>
      )}
      <details>
        <summary>Report this listing</summary>
        <form
          className="trade-fields"
          onSubmit={(event) => {
            event.preventDefault();
            void actions.post(
              "/market/" + id + "/report",
              { reason: new FormData(event.currentTarget).get("reason") },
              "Report sent for moderation.",
            );
          }}
        >
          <label>
            Reason
            <textarea name="reason" maxLength={1000} required />
          </label>
          <button className="button secondary" disabled={actions.busy}>
            Send report
          </button>
        </form>
      </details>
    </TradePanel>
  );
}
