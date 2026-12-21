export type NoteStatus = "requested" | "preparing" | "published";

export type BidItem = {
  bidderName: string;
  amount: number;
  placedAt: number;
  isMe?: boolean;
};

export type Note = {
  id: string;
  title: string;
  subject: string;
  author: string;
  teacherName?: string;
  body: string;
  requests: number;
  threshold?: number;
  status?: NoteStatus;
  notesContent?: string;
  startingBid?: number;
  ends?: number;
  file?: string;
  filename?: string;
};

export type MarketRow = Note & {
  status: NoteStatus;
  requestCount: number;
  threshold: number;
  thresholdReached: boolean;
  thresholdReachedAt?: number;
  requestedByMe: boolean;
  votes: number;
  auction: boolean;
  biddingOpen: boolean;
  biddingEnded: boolean;
  startingBid: number;
  biddingDurationMinutes?: number;
  bid: number;
  bidder?: string;
  bidderName?: string;
  bidCount: number;
  bids: BidItem[];
  ends?: number;
  publishedAt?: number;
  paid: boolean;
  paymentMethod?: string;
  paymentTransaction?: string;
  paymentPaidAt?: number;
  comments: string[];
  vote: number;
  owned?: boolean;
  createdByMe?: boolean;
  winning?: boolean;
  flagged?: boolean;
  payout?: string;
};

export type PaymentDetails = {
  id: string;
  title: string;
  subject: string;
  body: string;
  teacherName: string;
  winningBid: number;
  currency: string;
  winnerName: string;
  biddingEnded: boolean;
  ends: number;
  isWinner: boolean;
  paid: boolean;
  paymentStatus: string;
  paymentMethod?: string;
  transactionId?: string;
  invoice?: string;
  paidAt?: number;
  gatewayMode: "sslcommerz" | "sslcommerz_sandbox";
  bkashMode?: "bkash" | "bkash_sandbox";
  notesContent?: string;
  file?: string;
  filename?: string;
};

export type MarketNotification = {
  id: string;
  kind:
    | "threshold_reached"
    | "preparing_reminder"
    | "bidding_won"
    | "notes_published"
    | "notes_unlocked";
  title: string;
  detail: string;
  route: string;
  targetId?: string;
  createdAt: number;
};

export function formatRemaining(ends?: number, now = Date.now()): string {
  if (!ends) return "";
  const diff = ends - now;
  if (diff <= 0) return "Ended";
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m left`;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s left`;
  return `${mins}m ${secs}s left`;
}
