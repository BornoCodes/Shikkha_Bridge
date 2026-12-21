export type Slot = {
  id: string;
  tutor: string;
  topic: string;
  price: number;
  starts: string;
  ends: string;
  mine: boolean;
  booked: boolean;
  host: boolean;
};
export type Profile = { id: string; name: string };
export type Directory = { tutors: Profile[]; chats: Profile[] };
export type Message = { id: number; body: string; sent: string; mine: boolean };
export type Conversation = {
  name: string;
  host: boolean;
  meetUrl: string | null;
  more: boolean;
  messages: Message[];
};
