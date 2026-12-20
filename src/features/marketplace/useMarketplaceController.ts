import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../shared/api";
import { field, id, fileData } from "../../shared/forms";
import type { Props } from "../../app/page-props";
import type { Note, MarketRow } from "./marketplace.model";

export function useMarketplaceController({
  page,
  state,
  change,
  session,
  notice,
}: Pick<Props, "page" | "state" | "change" | "session" | "notice">) {
  const [posting, setPosting] = useState(false),
    [filter, setFilter] = useState(""),
    [hosted, setHosted] = useState<MarketRow[]>([]),
    [expanded, setExpanded] = useState(""),
    [error, setError] = useState("");
  const local: MarketRow[] = state.notes
    .filter((n) => !state.removed.includes(n.id))
    .map((note) => ({
      ...note,
      votes: note.requests + (state.votes[note.id] || 0),
      auction: state.auctions.includes(note.id),
      bid: state.bids[note.id] || 0,
      paid: false,
      comments: state.comments[note.id] || [],
      vote: state.votes[note.id] || 0,
    }));
  const load = async () => {
    if (session)
      try {
        setHosted(await api<MarketRow[]>("/market", undefined, session.token));
        setError("");
      } catch {
        setError("The marketplace is unavailable.");
      }
  };
  useEffect(() => {
    void load();
  }, [session]);
  const transact = async (action: string, payload: unknown) => {
    try {
      await api("/market/" + action, payload, session?.token);
      await load();
    } catch (e) {
      notice(e instanceof Error ? e.message : "Marketplace action failed.");
    }
  };
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget),
      file = data.get("file");
    let upload = {};
    if (file instanceof File && file.size) {
      if (file.size > 750000) {
        notice("Choose an attachment under 750 KB.");
        return;
      }
      if (!/\.(pdf|png|jpe?g|webp|docx?|txt)$/i.test(file.name)) {
        notice("Choose an image, PDF, Word document, or text file.");
        return;
      }
      upload = { file: await fileData(file), filename: file.name };
    }
    const note: Note = {
      id: id(),
      title: field(data, "title"),
      subject: field(data, "subject"),
      body: field(data, "body"),
      author: session?.name || "Ayesha Rahman",
      requests: 0,
      ...upload,
    };
    if (!note.title || !note.body) return;
    try {
      if (session) {
        await api("/market/note", note, session.token);
        await load();
      } else change((s) => ({ ...s, notes: [note, ...s.notes] }));
      setPosting(false);
      notice("Notes posted.");
    } catch (e) {
      notice(String(e));
    }
  };
  const rows = (session ? hosted : local).filter(
    (n) =>
      (page !== "auction" || n.auction) &&
      (n.title + " " + n.subject).toLowerCase().includes(filter.toLowerCase()),
  );
  const castVote = (note: MarketRow, vote: number) =>
    session
      ? void transact("vote", { id: note.id, vote })
      : change((s) => ({
          ...s,
          votes: { ...s.votes, [note.id]: vote },
          auctions:
            note.requests + vote >= 10 && !s.auctions.includes(note.id)
              ? [...s.auctions, note.id]
              : s.auctions,
        }));

  const bidOnNote = (e: FormEvent<HTMLFormElement>, note: MarketRow) => {
    e.preventDefault();
    const bid = Number(new FormData(e.currentTarget).get("bid"));
    if (bid <= note.bid) return;
    if (session) void transact("bid", { id: note.id, bid });
    else {
      change((s) => ({
        ...s,
        bids: { ...s.bids, [note.id]: bid },
      }));
      notice("Demo bid placed.");
    }
  };

  const checkout = async (note: MarketRow) => {
    if (!session) return;
    try {
      const payment = await api<{
        url?: string;
        paid?: boolean;
      }>("/market/checkout", { id: note.id }, session.token);
      if (payment.url) location.assign(payment.url);
      else if (payment.paid) {
        await load();
        notice("Payment confirmed.");
      }
    } catch (e) {
      notice(String(e));
    }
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

  return {
    posting,
    setPosting,
    filter,
    setFilter,
    expanded,
    setExpanded,
    error,
    submit,
    rows,
    castVote,
    bidOnNote,
    checkout,
    requestPayout,
    reportNote,
    submitDispute,
    submitComment,
  };
}
