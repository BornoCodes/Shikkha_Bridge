export type AdminData = {
  users: number;
  sessions: number;
  credits: number;
  activeBids: number;
  payouts: {
    id: string;
    seller: string;
    status: string;
    amount: number;
    destination: string;
  }[];
  teachers: { id: string; name: string }[];
  reports: { id: string; kind: string; title: string }[];
  feedback: { teacher: string; message: string; author: string }[];
  disputes: { id: string; title: string }[];
};
