export type Note = {
  id: string;
  title: string;
  subject: string;
  author: string;
  body: string;
  requests: number;
  file?: string;
  filename?: string;
};

export type MarketRow = Note & {
  votes: number;
  auction: boolean;
  bid: number;
  bidder?: string;
  ends?: number;
  paid: boolean;
  comments: string[];
  vote: number;
  owned?: boolean;
  winning?: boolean;
  flagged?: boolean;
  payout?: string;
};
