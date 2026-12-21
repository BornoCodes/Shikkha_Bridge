export type Session = {
  name: string;
  role: "student" | "teacher" | "admin";
  approved?: boolean;
  token: string;
};
