import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  ChartNoAxesColumnIncreasing,
  ClipboardList,
  FileText,
  MessageCircle,
  ShieldCheck,
  Star,
  Video,
} from "lucide-react";
import type { Session } from "../accounts/account.model";

export function StaffDashboard({
  session,
  navigate,
  refreshProfile,
}: {
  session: Session;
  navigate: (page: string) => void;
  refreshProfile: () => Promise<void>;
}) {
  const [checking, setChecking] = useState(false);
  const teacher = session.role === "teacher";
  const pending = teacher && !session.approved;
  const shortcuts = teacher
    ? [
        {
          page: "teaching-lessons",
          title: "My Published Lessons",
          description: "Review your videos, transcripts, and 5-section AI summaries.",
          Icon: BookOpen,
        },
        {
          page: "teacher-assignments",
          title: "Review AI Assignments",
          description:
            "Review, edit, and approve AI-generated assignments before students attempt them.",
          Icon: ClipboardList,
        },
        {
          page: "teacher-notes",
          title: "Notes Requests & Uploads",
          description:
            "See topics with 10+ student requests and upload notes for bidding.",
          Icon: FileText,
        },
        {
          page: "teacher-motivation",
          title: "Class Motivation",
          description:
            "Track class star totals, award bonus stars, and publish class challenges.",
          Icon: Star,
        },
        {
          page: "teacher-trackers",
          title: "Class Trackers",
          description:
            "Mark attendance, monitor at-risk students, and export progress reports.",
          Icon: ChartNoAxesColumnIncreasing,
        },
        {
          page: "teacher-feedback",
          title: "My Feedback",
          description:
            "View student lecture ratings, improvement insights, and reply to reviews.",
          Icon: MessageCircle,
        },
        {
          page: "consultation",
          title: "Tutor Chat",
          description:
            "Reply to students and share consultation slots or Google Meet links.",
          Icon: MessageCircle,
        },
      ]
    : [
      {
        page: "admin",
        title: "Teacher approvals",
        description:
          "Review teacher accounts awaiting permission to publish.",
        Icon: ShieldCheck,
      },
      {
        page: "admin",
        title: "Reports and disputes",
        description:
          "Review lesson reports, marketplace reports, and disputes.",
        Icon: ClipboardList,
      },
    ];
  return (
    <div className="page-stack">
      <section className="hero staff-hero">
        <div className="hero-art" />
        <div className="hero-content">
          <span className="eyebrow">
            {teacher ? <Video size={14} /> : <ShieldCheck size={14} />}{" "}
            {teacher ? "Teacher workspace" : "Admin workspace"}
          </span>
          <h1>{teacher ? "Teach on ShikkhaBridge" : "Manage ShikkhaBridge"}</h1>
          <p>
            {teacher
              ? pending
                ? "Your teacher account is awaiting admin approval. Once approved, you can publish video lessons and reply to students."
                : "Publish YouTube lessons, manage study materials, and answer questions from your students."
              : "Approve teachers and review reports in the moderation workspace."}
          </p>
          {pending ? (
            <button
              className="button coral"
              disabled={checking}
              onClick={async () => {
                setChecking(true);
                try {
                  await refreshProfile();
                } finally {
                  setChecking(false);
                }
              }}
            >
              {checking ? "Checking approval…" : "Check approval status"}
            </button>
          ) : (
            <button
              className="button coral"
              onClick={() => navigate(teacher ? "publish" : "admin")}
            >
              {teacher ? "Publish Video Lesson" : "Open Moderation"}{" "}
              <ArrowRight size={16} />
            </button>
          )}
        </div>
      </section>
      {!pending && (
        <div className="page-grid">
          {shortcuts.map(({ page, title, description, Icon }) => (
            <article className="panel staff-card" key={title}>
              <span className="lesson-symbol mint">
                <Icon size={21} />
              </span>
              <h2>{title}</h2>
              <p>{description}</p>
              <button className="text-link" onClick={() => navigate(page)}>
                Open {title.toLowerCase()} <ArrowRight size={14} />
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
