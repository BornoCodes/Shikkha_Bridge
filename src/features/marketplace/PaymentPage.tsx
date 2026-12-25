import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Check,
  CreditCard,
  Download,
  LockKeyhole,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { api } from "../../shared/api";
import type { Props } from "../../app/page-props";
import type { MarketRow, PaymentDetails } from "./marketplace.model";
import { WalletView } from "../trading/WalletView";
import "../trading/trading.css";

const SSLCOMMERZ_METHODS = [
  "Nagad",
  "Rocket",
  "bKash",
  "Visa / Mastercard",
] as const;

export function PaymentPage({
  page,
  lessonId: routeNoteId,
  state,
  change,
  session,
  notice,
  navigate,
}: Props) {
  const [section, setSection] = useState<"notes" | "wallet">(
    page === "wallet" && !routeNoteId ? "wallet" : "notes",
  );
  const [wonList, setWonList] = useState<MarketRow[]>([]);
  const [selectedId, setSelectedId] = useState(
    page === "wallet" ? "" : routeNoteId,
  );
  const walletOrderId = page === "wallet" ? routeNoteId : "";
  const [details, setDetails] = useState<PaymentDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [gateway, setGateway] = useState<"bkash" | "sslcommerz">("bkash");
  const [sslMethod, setSslMethod] = useState<string>("Nagad");
  const [accountRef, setAccountRef] = useState("01811000000");

  // bKash checkout fields
  const [bkashWallet, setBkashWallet] = useState("01770618575");
  const [bkashStep, setBkashStep] = useState<"wallet" | "verify">("wallet");
  const [bkashPaymentId, setBkashPaymentId] = useState("");
  const [bkashOtp, setBkashOtp] = useState("123456");
  const [bkashPin, setBkashPin] = useState("12121");
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    if (page === "wallet") {
      setSection("wallet");
    } else if (routeNoteId) {
      setSelectedId(routeNoteId);
      setSection("notes");
    }
  }, [page, routeNoteId]);

  // Load all auctions won by this student so opening "Notes Payment" directly from the sidebar works seamlessly.
  const loadWonList = useCallback(async () => {
    if (!session) {
      const demoWon: MarketRow[] = state.notes
        .filter((n) => n.id === "study-won-demo")
        .map((n) => {
          const paid = Boolean(state.paidNotes?.[n.id]);
          return {
            ...n,
            status: "published",
            requestCount: n.requests,
            threshold: 10,
            thresholdReached: true,
            requestedByMe: false,
            votes: n.requests,
            auction: true,
            biddingOpen: false,
            biddingEnded: true,
            startingBid: n.startingBid || 120,
            bid: Math.max(250, state.bids[n.id] || 0),
            bidderName: "Ayesha Rahman",
            bidCount: 1,
            bids: [],
            paid,
            comments: [],
            vote: 0,
            winning: true,
          };
        });
      setWonList(demoWon);
      if (!selectedId && demoWon.length > 0) setSelectedId(demoWon[0].id);
      return;
    }

    try {
      const all = await api<MarketRow[]>("/market", undefined, session.token);
      const mine = all.filter(
        (n) => n.status === "published" && n.biddingEnded && n.winning,
      );
      setWonList(mine);
      if (!selectedId && mine.length > 0) {
        const unpaidFirst = mine.find((n) => !n.paid) || mine[0];
        setSelectedId(unpaidFirst.id);
      }
    } catch {
      /* handled below */
    }
  }, [session, state.notes, state.bids, state.paidNotes, selectedId]);

  useEffect(() => {
    void loadWonList();
  }, [loadWonList]);

  const loadDetails = useCallback(async () => {
    if (!selectedId) {
      setDetails(null);
      setError("");
      setLoading(false);
      return;
    }
    setLoading(true);
    if (!session) {
      const demo = state.notes.find((n) => n.id === selectedId);
      if (!demo) {
        setError("Notes auction not found.");
        setLoading(false);
        return;
      }
      const paid = Boolean(state.paidNotes?.[selectedId]);
      const bid =
        selectedId === "study-won-demo"
          ? Math.max(250, state.bids[selectedId] || 0)
          : state.bids[selectedId] || 180;
      setDetails({
        id: demo.id,
        title: demo.title,
        subject: demo.subject,
        body: demo.body,
        teacherName: demo.teacherName || demo.author,
        winningBid: bid,
        currency: "BDT",
        winnerName: "Ayesha Rahman",
        biddingEnded: true,
        ends: demo.ends || Date.now() - 60000,
        isWinner: true,
        paid,
        paymentStatus: paid ? "paid" : "unpaid",
        paymentMethod: state.paidNotes?.[selectedId]?.method,
        transactionId: state.paidNotes?.[selectedId]?.transactionId,
        paidAt: state.paidNotes?.[selectedId]?.paidAt,
        gatewayMode: "sslcommerz_sandbox",
        bkashMode: "bkash_sandbox",
        notesContent: paid ? demo.notesContent : undefined,
        file: paid ? demo.file : undefined,
        filename: demo.filename,
      });
      setError("");
      setLoading(false);
      return;
    }

    try {
      const data = await api<PaymentDetails>(
        `/market/payment/${selectedId}`,
        undefined,
        session.token,
      );
      setDetails(data);
      setError("");
    } catch (err) {
      setDetails(null);
      setError(
        err instanceof Error
          ? err.message
          : "Only the highest bidder can access payment for these notes.",
      );
    } finally {
      setLoading(false);
    }
  }, [selectedId, session, state.notes, state.bids, state.paidNotes]);

  useEffect(() => {
    void loadDetails();
  }, [loadDetails]);

  const handleBkashStart = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!details || paying) return;
    setPaying(true);
    try {
      if (!session) {
        setBkashPaymentId("BKASH-DEMO-" + details.id.slice(0, 6).toUpperCase());
        setBkashStep("verify");
        notice("bKash sandbox OTP ready (test OTP: 123456, PIN: 12121).");
        return;
      }
      const init = await api<{
        mode?: "bkash" | "bkash_sandbox";
        url?: string;
        paymentId?: string;
        paid?: boolean;
      }>("/market/bkash/init", { id: details.id }, session.token);

      if (init.paid) {
        await loadDetails();
        await loadWonList();
        return;
      }
      if (init.mode === "bkash" && init.url) {
        window.location.assign(init.url);
        return;
      }
      setBkashPaymentId(init.paymentId || "");
      setBkashStep("verify");
      notice("Enter OTP (123456) and PIN (12121) to confirm bKash payment.");
    } catch (err) {
      notice(err instanceof Error ? err.message : "bKash checkout failed.");
    } finally {
      setPaying(false);
    }
  };

  const handleBkashConfirm = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!details || paying) return;
    setPaying(true);
    try {
      if (!session) {
        const trx =
          "BKS" + Math.random().toString(36).slice(2, 10).toUpperCase();
        change((s) => ({
          ...s,
          paidNotes: {
            ...s.paidNotes,
            [details.id]: {
              transactionId: trx,
              method: `bKash (${bkashWallet.slice(0, 3)}••••${bkashWallet.slice(-4)})`,
              paidAt: Date.now(),
            },
          },
        }));
        setBkashStep("wallet");
        notice("bKash payment confirmed! Your notes are now unlocked.");
        return;
      }
      await api(
        "/market/bkash/confirm-sandbox",
        {
          id: details.id,
          paymentId: bkashPaymentId,
          wallet: bkashWallet,
          otp: bkashOtp,
          pin: bkashPin,
        },
        session.token,
      );
      setBkashStep("wallet");
      notice("bKash payment verified! Your notes are now unlocked.");
      await loadDetails();
      await loadWonList();
    } catch (err) {
      notice(err instanceof Error ? err.message : "bKash confirmation failed.");
    } finally {
      setPaying(false);
    }
  };

  const handleSslCommerzPay = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!details || paying) return;
    setPaying(true);
    try {
      if (!session) {
        const trx =
          "SSLCZ-" + Math.random().toString(36).slice(2, 8).toUpperCase();
        change((s) => ({
          ...s,
          paidNotes: {
            ...s.paidNotes,
            [details.id]: {
              transactionId: trx,
              method: `SSLCommerz · ${sslMethod}`,
              paidAt: Date.now(),
            },
          },
        }));
        notice("SSLCommerz payment confirmed! Your notes are now unlocked.");
        return;
      }
      const init = await api<{
        mode?: "sslcommerz" | "sslcommerz_sandbox";
        url?: string;
        tranId?: string;
        paid?: boolean;
      }>("/market/sslcommerz/init", { id: details.id }, session.token);

      if (init.paid) {
        await loadDetails();
        await loadWonList();
        return;
      }
      if (init.mode === "sslcommerz" && init.url) {
        window.location.assign(init.url);
        return;
      }
      await api(
        "/market/sslcommerz/confirm-sandbox",
        {
          id: details.id,
          tranId: init.tranId,
          method: sslMethod,
          accountRef,
        },
        session.token,
      );
      notice("SSLCommerz payment verified! Your notes are now unlocked.");
      await loadDetails();
      await loadWonList();
    } catch (err) {
      notice(err instanceof Error ? err.message : "Payment failed.");
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="page-stack">
      <div className="controls">
        <button
          type="button"
          className={"button " + (section === "notes" ? "primary" : "outline")}
          onClick={() => setSection("notes")}
        >
          <CreditCard size={15} /> Notes Payment (bKash / SSLCommerz)
        </button>
        <button
          type="button"
          className={"button " + (section === "wallet" ? "primary" : "outline")}
          onClick={() => setSection("wallet")}
        >
          <ShieldCheck size={15} /> My Wallet
        </button>
      </div>

      {section === "wallet" ? (
        session ? (
          <WalletView
            token={session.token}
            id={walletOrderId}
            navigate={navigate}
          />
        ) : (
          <div className="panel">
            <h2>Sign in to open your Wallet</h2>
            <p>
              Use the account menu in the top-right to sign in and manage your
              wallet balance, top-ups, and transaction receipts.
            </p>
          </div>
        )
      ) : (
        <>
          {/* Selector when student has won one or more auctions */}
          {wonList.length > 0 && (
            <div className="controls">
              {wonList.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={
                    "button " + (selectedId === item.id ? "primary" : "outline")
                  }
                  onClick={() => {
                    setSelectedId(item.id);
                    setBkashStep("wallet");
                  }}
                >
                  {item.paid ? <Check size={14} /> : <CreditCard size={14} />}{" "}
                  {item.title} (৳{item.bid})
                </button>
              ))}
            </div>
          )}

      {loading ? (
        <div className="panel">Loading payment details…</div>
      ) : error ? (
        <div className="panel page-stack">
          <h2>
            <LockKeyhole size={18} className="inline" /> Access Restricted
          </h2>
          <p>{error}</p>
          <button
            className="button outline justify-self-start"
            onClick={() => navigate("auction")}
          >
            Go to Notes Bidding
          </button>
        </div>
      ) : !details ? (
        <div className="panel page-stack">
          <h2>No Won Notes Pending Payment</h2>
          <p>
            When you win a bidding auction on teacher-published notes, it will
            appear here so you can pay via <strong>bKash</strong> or{" "}
            <strong>SSLCommerz</strong> and unlock access.
          </p>
          <button
            className="button primary justify-self-start"
            onClick={() => navigate("auction")}
          >
            Browse Notes Bidding
          </button>
        </div>
      ) : (
        <>
          <section className="panel form-stack">
            <div className="panel-heading">
              <div>
                <p className="subject">
                  {details.subject.toUpperCase()} · Teacher:{" "}
                  {details.teacherName}
                </p>
                <h2>{details.title}</h2>
              </div>
              <span className="week-pill">
                {details.paid
                  ? "Paid · Unlocked"
                  : details.paymentStatus === "failed"
                    ? "Payment Failed · Retry"
                    : details.paymentStatus === "cancelled"
                      ? "Payment Cancelled"
                      : details.paymentStatus === "pending"
                        ? "Payment Pending"
                        : `Due: ৳${details.winningBid} BDT`}
              </span>
            </div>
            <p>{details.body}</p>
            <p>
              Winning Bidder: <strong>{details.winnerName}</strong> · Winning
              Bid: <strong>৳{details.winningBid} BDT</strong>
            </p>
          </section>

          {details.paid ? (
            <section className="panel page-stack">
              <h2>
                <Check size={18} className="inline" /> Payment Successful —
                Notes Unlocked
              </h2>
              <p>
                Transaction ID: <strong>{details.transactionId}</strong> ·
                Method: <strong>{details.paymentMethod}</strong>
              </p>
              {details.notesContent && (
                <div className="panel">
                  <p className="whitespace-pre-line">{details.notesContent}</p>
                </div>
              )}
              {details.file && (
                <a
                  className="button primary justify-self-start"
                  href={details.file}
                  download={details.filename || "notes"}
                >
                  <Download size={15} />{" "}
                  {details.filename || "Download Notes"}
                </a>
              )}
            </section>
          ) : (
            <section className="panel form-stack">
              <div className="controls">
                <button
                  type="button"
                  className={
                    "button " + (gateway === "bkash" ? "primary" : "outline")
                  }
                  onClick={() => setGateway("bkash")}
                >
                  <Smartphone size={15} /> bKash
                </button>
                <button
                  type="button"
                  className={
                    "button " +
                    (gateway === "sslcommerz" ? "primary" : "outline")
                  }
                  onClick={() => setGateway("sslcommerz")}
                >
                  <CreditCard size={15} /> SSLCommerz
                </button>
              </div>

              {gateway === "bkash" ? (
                bkashStep === "wallet" ? (
                  <form
                    className="form-stack"
                    onSubmit={(e) => void handleBkashStart(e)}
                  >
                    <h3>Pay with bKash (৳{details.winningBid} BDT)</h3>
                    <label>
                      bKash Wallet Number
                      <input
                        type="tel"
                        value={bkashWallet}
                        onChange={(e) => setBkashWallet(e.target.value)}
                        required
                        pattern="(\+?88)?01[3-9][0-9]{8}"
                        placeholder="017XXXXXXXX"
                      />
                    </label>
                    <button
                      className="button coral justify-self-start"
                      disabled={paying}
                    >
                      <Smartphone size={15} />{" "}
                      {paying
                        ? "Starting bKash…"
                        : `Continue with bKash (৳${details.winningBid})`}
                    </button>
                  </form>
                ) : (
                  <form
                    className="form-stack"
                    onSubmit={(e) => void handleBkashConfirm(e)}
                  >
                    <h3>Confirm bKash Payment ({bkashWallet})</h3>
                    <div className="segment-time-grid">
                      <label>
                        Verification OTP (Sandbox: 123456)
                        <input
                          value={bkashOtp}
                          onChange={(e) => setBkashOtp(e.target.value)}
                          required
                          maxLength={6}
                        />
                      </label>
                      <label>
                        bKash PIN (Sandbox: 12121)
                        <input
                          type="password"
                          value={bkashPin}
                          onChange={(e) => setBkashPin(e.target.value)}
                          required
                          maxLength={5}
                        />
                      </label>
                    </div>
                    <div className="controls">
                      <button className="button coral" disabled={paying}>
                        <ShieldCheck size={15} />{" "}
                        {paying
                          ? "Verifying…"
                          : `Confirm Payment (৳${details.winningBid})`}
                      </button>
                      <button
                        type="button"
                        className="button outline"
                        onClick={() => setBkashStep("wallet")}
                      >
                        Back
                      </button>
                    </div>
                  </form>
                )
              ) : (
                <form
                  className="form-stack"
                  onSubmit={(e) => void handleSslCommerzPay(e)}
                >
                  <h3>Pay with SSLCommerz (৳{details.winningBid} BDT)</h3>
                  <div className="controls">
                    {SSLCOMMERZ_METHODS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={
                          "button " + (sslMethod === m ? "primary" : "outline")
                        }
                        onClick={() => {
                          setSslMethod(m);
                          setAccountRef(
                            m.includes("Visa")
                              ? "4242424242424242"
                              : "01811000000",
                          );
                        }}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <label>
                    {sslMethod.includes("Visa")
                      ? "Card Number (Sandbox)"
                      : `${sslMethod} Account Number (Sandbox)`}
                    <input
                      value={accountRef}
                      onChange={(e) => setAccountRef(e.target.value)}
                      required
                      maxLength={30}
                    />
                  </label>
                  <button
                    className="button coral justify-self-start"
                    disabled={paying}
                  >
                    <ShieldCheck size={15} />{" "}
                    {paying
                      ? "Processing…"
                      : `Pay ৳${details.winningBid} via SSLCommerz`}
                  </button>
                </form>
              )}

              <small>
                <LockKeyhole size={13} className="inline" /> Notes remain locked
                until payment is confirmed.
              </small>
            </section>
          )}
        </>
      )}
        </>
      )}
    </div>
  );
}
