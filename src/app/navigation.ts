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
} from "lucide-react";
export const navigation = [
  {
    label: "WORKSPACE",
    items: [
      ["dashboard", "Dashboard", House],
      ["planner", "Study Planner", CalendarDays],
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
    label: "GROWTH",
    items: [
      ["progress", "My Progress", ChartNoAxesColumnIncreasing],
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
    ],
  },
] as const;
export const adminNavigation = [
  {
    label: "ADMINISTRATION",
    items: [
      ["dashboard", "Admin Dashboard", House],
      ["admin", "Moderation", ShieldCheck],
    ],
  },
] as const;
export const pendingNavigation = [
  { label: "TEACHING", items: [["dashboard", "Teacher Dashboard", House]] },
] as const;
export const studentTools = ["exam", "feedback", "checklist"];
export const titles: Record<string, string> = {
  ...Object.fromEntries(
    navigation.flatMap((group) =>
      group.items.map(([key, label]) => [key, label]),
    ),
  ),
  exam: "Exam Simulator",
  feedback: "Tutor Feedback",
  checklist: "Checklist",
  admin: "Moderation",
  publish: "Publish Video Lesson",
  "teaching-lessons": "My Published Lessons",
};
export const validPage = () => {
  const key = location.hash.slice(1).split("/")[0];
  return Object.hasOwn(titles, key) ? key : "dashboard";
};
export const readLesson = () =>
  location.hash.slice(1).split("/")[1]?.split("?")[0] || "";
