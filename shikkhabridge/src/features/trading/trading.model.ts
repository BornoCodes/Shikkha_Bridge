export type Sale = {
  id: string;
  requestId: string | null;
  title: string;
  course: string;
  topic: string;
  description: string;
  price: number;
  minimum: number;
  buyNow: number | null;
  bidCount: number;
  thumbnail: string | null;
  seller: string;
  sellerRating: number | null;
  verified: boolean;
  ends: string;
  status: string;
};
export type SaleDetail = Sale & {
  preview: string | null;
  own: boolean;
  watching: boolean;
  leading: boolean;
  canBidOnRequest: boolean;
  bids: Array<{
    amount: number;
    bidder: string;
    automatic: boolean;
    created: string;
  }>;
  reviews: Array<{ rating: number; review: string; created: string }>;
};
export type Purchase = {
  listing: string;
  kind: "notes" | "consultation";
  amount: number;
  commission: number;
  refunded: number;
  status: string;
  releaseAt: string;
  dispute: string | null;
  rating: number | null;
  review: string | null;
  created: string;
  item?: { title: string; course: string; topic: string };
};
export type Listing = {
  id: string;
  seller: string;
  title: string;
  course: string;
  topic: string;
  description: string;
  status: string;
  bidCount: number;
  approved: boolean;
  hidden: boolean;
  requestId: string | null;
};
export type Sales = {
  listings: Listing[];
  orders: Purchase[];
  totals: {
    sales: number;
    commission: number;
    escrow: number;
    available: number;
  };
};
export type Demand = {
  id: string;
  course: string;
  topic: string;
  description: string;
  count: number;
  average: number | null;
  status: string;
  threshold: number;
  deadline: string;
  important: boolean;
  own: boolean;
  joined: boolean;
  claimed: boolean;
  listings: Array<{ id: string; title: string }>;
};
export type Order = {
  id: string;
  listing: string | null;
  consultation: string | null;
  amount: number;
  gateway: string;
  status: string;
  created: string;
  expires: string;
  checkoutUrl: string | null;
  providerTransaction: string | null;
};
export type Withdrawal = {
  id: string;
  account?: string;
  amount: number;
  status: string;
  methodLabel: string;
  created: string;
  reference: string | null;
};
export type Wallet = {
  sandbox: boolean;
  available: number;
  held: number;
  escrow: number;
  pendingWithdrawal: number;
  minTopUp: number;
  minWithdrawal: number;
  methodLabel: string | null;
  earnings: { sales: number; commission: number; pending: number };
  consultations: Array<{
    listing: string;
    own: boolean;
    amount: number;
    commission: number;
    refunded: number;
    status: string;
    releaseAt: string;
    sessionEnds?: string;
    title: string;
  }>;
  orders: Order[];
  withdrawals: Withdrawal[];
  movements: Array<{
    id: string;
    kind: string;
    amount: number;
    created: string;
    reference: string;
  }>;
};
export type Rules = {
  commissionBps: number;
  threshold: number;
  collectionHours: number;
  submissionHours: number;
  increment: number;
  minTopUp: number;
  minWithdrawal: number;
  reviewHours: number;
  joinersOnly: boolean;
  useAverageBudget: boolean;
};
export type Mod = {
  sandbox: boolean;
  rules: Rules | null;
  listings: Listing[];
  withdrawals: Withdrawal[];
  reports: Array<{ listing: string; account: string; reason: string }>;
  disputes: Purchase[];
  orders: Array<
    Order & {
      payer: string;
      account: string;
      transaction: string | null;
      gatewayIssue: string | null;
    }
  >;
  revenue: {
    volume: number;
    commission: number;
    refunds: number;
    pending: number;
  };
};
export type RequestMod = {
  requests: Demand[];
  rules: Rules | null;
  analytics: {
    count: number;
    fulfilled: number;
    averageMinutes: number | null;
    popular: Array<{ course: string; topic: string; members: number }>;
  };
};
export type Notice = {
  id: number;
  target: string;
  read: boolean;
  message: string;
  created: string;
};
export type Attachment = { file: string; filename: string };
