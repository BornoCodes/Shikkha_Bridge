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
      ["exam", "Exam Simulator", FileText],
      ["feedback", "Tutor Feedback", MessageCircle],
    ],
  },
  {
    label: "COMMUNITY",
    items: [
      ["notes", "Notes Marketplace", FileText],
      ["auction", "Auctions", Gavel],
      ["consultation", "Tutor Chat", MessageCircle],
    ],
  },
  {
    label: "STUDENT MARKETPLACE",
    items: [
      ["trade", "Notes Auctions", Gavel],
      ["requests", "Notes Requests", ClipboardList],
      ["my-sales", "My Notes for Sale", Plus],
      ["purchases", "My Purchases", BookOpen],
      ["wallet", "Wallet", Wallet],
    ],
  },
  {
    label: "GROWTH",
    items: [
      ["progress", "My Progress", ChartNoAxesColumnIncreasing],
      ["stars", "My Stars", Target],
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
      ["consultation", "Tutor Chat", MessageCircle],
      ["request-admin", "Request Moderation", ShieldCheck],
      ["wallet", "Wallet", Wallet],
      ["class-mistakes", "Class Mistakes", BookOpen],
      ["class-trackers", "Class Trackers", ClipboardList],
      ["teacher-feedback", "My Feedback", MessageCircle],
    ],
  },
] as const;
export const adminNavigation = [
  {
    label: "ADMINISTRATION",
    items: [
      ["dashboard", "Admin Dashboard", House],
      ["admin", "Moderation", ShieldCheck],
      ["feedback-review", "Learning & Feedback Moderation", ShieldCheck],
      ["trade-admin", "Marketplace Moderation", Gavel],
      ["request-admin", "Request Moderation", ClipboardList],
    ],
  },
] as const;
export const pendingNavigation = [
  { label: "TEACHING", items: [["dashboard", "Teacher Dashboard", House]] },
] as const;
export const studentTools = ["tutor-reviews"];
export const titles: Record<string, string> = {
  ...Object.fromEntries(
    navigation.flatMap((group) =>
      group.items.map(([key, label]) => [key, label]),
    ),
  ),
  "tutor-reviews": "Tutor Reviews",
  "class-mistakes": "Class Mistakes",
  "class-trackers": "Class Trackers",
  "teacher-feedback": "My Feedback",
  "feedback-review": "Learning & Feedback Moderation",
  admin: "Moderation",
  "trade-admin": "Marketplace Moderation",
  "request-admin": "Request Moderation",
  publish: "Publish Video Lesson",
  "teaching-lessons": "My Published Lessons",
};
export const validPage = () => {
  const key = location.hash.slice(1).split("/")[0];
  return Object.hasOwn(titles, key) ? key : "dashboard";
};
export const readLesson = () =>
  location.hash.slice(1).split("/")[1]?.split("?")[0] || "";
