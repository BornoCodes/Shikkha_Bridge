import {
  BookOpen,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  ClipboardList,
  FileText,
  Gavel,
  House,
  Layers3,
  Leaf,
  MessageCircle,
  Plus,
  ShieldCheck,
  Star,
  Target,
  Video,
  Wallet,
} from "lucide-react";

export const navigation = [
  {
    label: "WORKSPACE",
    items: [
      ["dashboard", "Dashboard", House],
      ["planner", "Study Planner", CalendarDays],
      ["checklist", "Academic Checklist", ClipboardList],
      ["lessons", "Video Lessons", Video],
      ["assignments", "Assignments", ClipboardList],
    ],
  },
  {
    label: "REVIEW",
    items: [
      ["weak", "Weak Topics", Target],
      ["flashcards", "Flashcards", Layers3],
      ["mistakes", "Mistake Notebook", BookOpen],
      ["exam", "Exam Simulator", ClipboardList],
    ],
  },
  {
    label: "COMMUNITY",
    items: [
      ["notes", "Notes Requests", FileText],
      ["auction", "Notes Bidding", Gavel],
      ["consultation", "Tutor Chat", MessageCircle],
      ["feedback", "My Feedback", Star],
    ],
  },
  {
    label: "STUDENT MARKETPLACE",
    items: [
      ["purchases", "My Purchases", BookOpen],
      ["payment", "Wallet & Payment", Wallet],
    ],
  },
  {
    label: "GROWTH",
    items: [
      ["progress", "My Stars", Star],
      ["trackers", "Academic Trackers", ChartNoAxesColumnIncreasing],
      ["forest", "My Forest", Leaf],
    ],
  },
] as const;

export const teacherNavigation = [
  {
    label: "TEACHING",
    items: [
      ["dashboard", "Teacher Dashboard", House],
      ["publish", "Publish Video Lesson", Plus],
      ["teaching-lessons", "My Published Lessons", BookOpen],
      ["teacher-assignments", "Review Assignments", ClipboardList],
      ["teacher-notes", "Notes Requests & Uploads", FileText],
      ["teacher-motivation", "Class Motivation", Star],
      ["teacher-trackers", "Class Trackers", ChartNoAxesColumnIncreasing],
      ["teacher-feedback", "My Feedback", MessageCircle],
      ["consultation", "Tutor Chat", MessageCircle],
      ["request-admin", "Request Moderation", ShieldCheck],
      ["wallet", "Wallet", Wallet],
    ],
  },
] as const;

export const adminNavigation = [
  {
    label: "ADMINISTRATION",
    items: [
      ["dashboard", "Admin Dashboard", House],
      ["admin", "Moderation Panel", ShieldCheck],
      ["trade-admin", "Marketplace Moderation", Gavel],
      ["request-admin", "Request Moderation", ClipboardList],
    ],
  },
] as const;

export const pendingNavigation = [
  { label: "TEACHING", items: [["dashboard", "Teacher Dashboard", House]] },
] as const;

export const studentTools = ["exam", "feedback", "wallet", "trackers"];

export const titles: Record<string, string> = {
  ...Object.fromEntries(
    navigation.flatMap((group) =>
      group.items.map(([key, label]) => [key, label]),
    ),
  ),
  exam: "Exam Simulator",
  feedback: "My Tutor Feedback",
  payment: "Wallet & Payment",
  wallet: "Wallet & Payment",
  trackers: "Academic Trackers",
  admin: "Admin Moderation Panel",
  "trade-admin": "Marketplace Moderation",
  "request-admin": "Request Moderation",
  publish: "Publish Video Lesson",
  "teaching-lessons": "My Published Lessons",
  "teacher-notes": "Notes Requests & Uploads",
  "teacher-assignments": "Review AI Assignments",
  "teacher-motivation": "Class Motivation",
  "teacher-trackers": "Class Academic Trackers",
  "teacher-feedback": "My Tutor Feedback",
};

export const validPage = () => {
  const key = location.hash.slice(1).split("/")[0];
  return Object.hasOwn(titles, key) ? key : "dashboard";
};

export const readLesson = () =>
  location.hash.slice(1).split("/")[1]?.split("?")[0] || "";
