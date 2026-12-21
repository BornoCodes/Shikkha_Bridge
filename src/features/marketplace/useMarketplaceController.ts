import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "../../shared/api";
import { field, id } from "../../shared/forms";
import type { Props } from "../../app/page-props";
import type { MarketRow, Note, NoteStatus } from "./marketplace.model";

const DEMO_THRESHOLD = 10;

export function useMarketplaceController({
  page,
  state,
  change,
  session,
  notice,
  navigate,
}: Pick<
  Props,
  "page" | "state" | "change" | "session" | "notice" | "navigate"
>) {
  const [posting, setPosting] = useState(false);
  const [filter, setFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | NoteStatus>("all");
  const [hosted, setHosted] = useState<MarketRow[]>([]);
  const [expanded, setExpanded] = useState("");
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const local: MarketRow[] = state.notes
    .filter((n) => !state.removed.includes(n.id))
    .map((note) => {
      const myVote = state.votes[note.id] === 1 ? 1 : 0;
      const requestCount = Math.max(0, note.requests + myVote);
      const threshold = note.threshold || DEMO_THRESHOLD;
      const isPublished =
        note.status === "published" || state.auctions.includes(note.id);
      const status: NoteStatus = isPublished
        ? "published"
        : note.status === "preparing"
          ? "preparing"
          : "requested";
      const ends =
        note.ends ??
        (isPublished ? Date.now() + 86400000 : 0);
      const bid = state.bids[note.id] || (note.id === "study-photosynthesis" ? 180 : 0);
      const paid = Boolean(state.paidNotes?.[note.id]);
      const biddingOpen = status === "published" && ends > now;
      const biddingEnded = status === "published" && ends > 0 && ends <= now;
      const winning =
        status === "published" &&
        (Boolean(state.bids[note.id]) || note.id === "study-won-demo");

      return {
        ...note,
        status,
        requestCount,
        threshold,
        thresholdReached: requestCount >= threshold,
        requestedByMe: myVote === 1,
        votes: requestCount,
        auction: status === "published",
        biddingOpen,
        biddingEnded,
        startingBid: note.startingBid || 50,
        bid: note.id === "study-won-demo" ? Math.max(250, bid) : bid,
        bidderName:
          winning
            ? "Ayesha Rahman"
            : bid > 0
              ? "Nusrat Jahan"
              : undefined,
        bidCount: bid > 0 ? 2 : 0,
        bids:
          bid > 0
            ? [
                {
                  bidderName: winning ? "Ayesha Rahman" : "Nusrat Jahan",
                  amount: note.id === "study-won-demo" ? Math.max(250, bid) : bid,
                  placedAt: now - 300000,
                  isMe: winning,
                },
              ]
            : [],
        ends,
        paid,
        notesContent: paid ? note.notesContent : undefined,
        file: paid ? note.file : undefined,
        comments: state.comments[note.id] || [],
        vote: myVote,
        winning,
      };
    });

  const load = useCallback(async () => {
    if (!session) return;
    try {
      setHosted(await api<MarketRow[]>("/market", undefined, session.token));
      setError("");
    } catch {
      setError("The marketplace is unavailable.");
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  const transact = async (action: string, payload: unknown) => {
    try {
      await api("/market/" + action, payload, session?.token);
      await load();
      return true;
    } catch (e) {
      notice(e instanceof Error ? e.message : "Marketplace action failed.");
      return false;
    }
  };

  /** Feature 1: Student submits a new topic notes request. */
  const submitRequest = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const title = field(data, "title");
    const subject = field(data, "subject");
    const body = field(data, "body");
    if (!title || !subject || !body) return;

    try {
      if (session) {
        await api("/market/request", { title, subject, body }, session.token);
        await load();
      } else {
        const note: Note = {
          id: id(),
          title,
          subject,
          body,
          author: "Ayesha Rahman",
          requests: 1,
          threshold: DEMO_THRESHOLD,
          status: "requested",
        };
        change((s) => ({
          ...s,
          notes: [note, ...s.notes],
          votes: { ...s.votes, [note.id]: 1 },
        }));
      }
      form.reset();
      setPosting(false);
      notice(
        "Notes request submitted! Teachers will be notified once 10 students request this topic.",
      );
    } catch (err) {
      notice(err instanceof Error ? err.message : "Could not submit request.");
    }
  };

  /** Feature 1: Toggle student's request on an existing topic. */
  const toggleRequest = async (note: MarketRow) => {
    if (note.status === "published") return;
    if (session) {
      try {
        const res = await api<{
          requestCount: number;
          threshold: number;
          thresholdReached: boolean;
        }>("/market/toggle-request", { id: note.id }, session.token);
        await load();
        if (res.thresholdReached && !note.thresholdReached) {
          notice(
            `Threshold reached (${res.requestCount}/${res.threshold})! Teachers have been notified to prepare these notes.`,
          );
        }
      } catch (e) {
        notice(e instanceof Error ? e.message : "Could not update request.");
      }
    } else {
      const nextVote = note.requestedByMe ? 0 : 1;
      const nextCount = note.requests + nextVote;
      change((s) => ({
        ...s,
        votes: { ...s.votes, [note.id]: nextVote },
      }));
      if (nextCount >= note.threshold && !note.thresholdReached) {
        notice(
          `10 students reached! Teachers are now notified to prepare and upload "${note.title}".`,
        );
      }
    }
  };

  /** Feature 2: Student places or increases a bid on published notes. */
  const bidOnNote = async (e: FormEvent<HTMLFormElement>, note: MarketRow) => {
    e.preventDefault();
    const form = e.currentTarget;
    const bid = Number(new FormData(form).get("bid"));
    const minBid = Math.max(note.startingBid || 1, note.bid + 1);
    if (!Number.isSafeInteger(bid) || bid < minBid) {
      notice(`Enter a whole-taka bid of at least ৳${minBid}.`);
      return;
    }
    if (session) {
      const ok = await transact("bid", { id: note.id, bid });
      if (ok) {
        form.reset();
        notice(`Bid of ৳${bid} placed! You are currently the highest bidder.`);
      }
    } else {
      change((s) => ({
        ...s,
        bids: { ...s.bids, [note.id]: bid },
      }));
      form.reset();
      notice(`Demo bid of ৳${bid} placed! You hold the highest bid.`);
    }
  };

  /** Feature 3: Redirect winning student to the dedicated SSLCommerz Payment Page. */
  const openPaymentPage = (note: MarketRow) => {
    navigate("payment", note.id);
  };

  const requestPayout = (e: FormEvent<HTMLFormElement>, note: MarketRow) => {
    e.preventDefault();
    const destination = field(new FormData(e.currentTarget), "destination");
    void transact("payout", { id: note.id, destination });
  };

  const reportNote = (note: MarketRow) => {
    if (session) void transact("report", { id: note.id });
    else
      change((s) => ({
        ...s,
        flags: [...s.flags, { kind: "notes", id: note.id }],
      }));
    notice("Report submitted.");
  };

  const submitDispute = (e: FormEvent<HTMLFormElement>, note: MarketRow) => {
    e.preventDefault();
    const message = field(new FormData(e.currentTarget), "message");
    void transact("dispute", { id: note.id, message });
    setExpanded("");
  };

  const submitComment = (e: FormEvent<HTMLFormElement>, note: MarketRow) => {
    e.preventDefault();
    const message = field(new FormData(e.currentTarget), "comment");
    if (!message) return;
    if (session) void transact("comment", { id: note.id, message });
    else
      change((s) => ({
        ...s,
        comments: {
          ...s.comments,
          [note.id]: [...note.comments, message],
        },
      }));
    e.currentTarget.reset();
  };

  const allRows = session ? hosted : local;
  const rows = allRows.filter((n) => {
    const matchesSearch = (n.title + " " + n.subject + " " + n.body)
      .toLowerCase()
      .includes(filter.toLowerCase());
    if (!matchesSearch) return false;
    if (page === "auction") return n.status === "published" && Boolean(n.ends);
    if (statusFilter !== "all") return n.status === statusFilter;
    return true;
  });

  return {
    posting,
    setPosting,
    filter,
    setFilter,
    statusFilter,
    setStatusFilter,
    expanded,
    setExpanded,
    error,
    now,
    rows,
    submitRequest,
    toggleRequest,
    bidOnNote,
    openPaymentPage,
    requestPayout,
    reportNote,
    submitDispute,
    submitComment,
  };
}
