import type { Props } from "./page-props";
import { LessonView } from "../features/lessons/LessonView";
import { Publish } from "../features/lessons/Publish";
import { Marketplace } from "../features/marketplace/Marketplace";
import { TeacherNotes } from "../features/marketplace/TeacherNotes";
import { PaymentPage } from "../features/marketplace/PaymentPage";
import { TeacherAssignments } from "../features/study/TeacherAssignments";
import { TeacherMotivation } from "../features/motivation/TeacherMotivation";
import { TeacherFeedback } from "../features/tutoring/TeacherFeedback";
import { StudentTrackers } from "../features/academics/StudentTrackers";
import { TeacherTrackers } from "../features/academics/TeacherTrackers";
import { WeeklyPlanner } from "../features/academics/WeeklyPlanner";
import { AcademicChecklist } from "../features/academics/AcademicChecklist";
import { Exam } from "../features/study/Exam";
import { Flashcards } from "../features/study/Flashcards";
import { Admin } from "../features/moderation/Admin";
import { LessonCatalog } from "../features/lessons/LessonCatalog";
import { WeakTopics } from "../features/study/WeakTopics";
import { Mistakes } from "../features/study/Mistakes";
import { Progress } from "../features/workspace/Progress";
import { Assignments } from "../features/study/Assignments";
import { Feedback } from "../features/tutoring/Feedback";
import { TutorWorkspace } from "../features/tutoring/TutorWorkspace";
import { TradingPages } from "../features/trading/TradingPages";

export function Pages(props: Props) {
  switch (props.page) {
    case "lessons": {
      const lesson = props.catalog.find((item) => item.id === props.lessonId);
      return lesson ? (
        <LessonView {...props} lesson={lesson} />
      ) : (
        <LessonCatalog {...props} />
      );
    }
    case "notes":
    case "auction":
      return <Marketplace {...props} />;
    case "payment":
      return <PaymentPage {...props} />;
    case "wallet":
      return props.session?.role === "student" ? (
        <PaymentPage {...props} />
      ) : (
        <TradingPages key={props.page} {...props} />
      );
    case "teacher-notes":
      return <TeacherNotes {...props} />;
    case "teacher-assignments":
      return <TeacherAssignments {...props} />;
    case "teacher-motivation":
      return <TeacherMotivation {...props} />;
    case "teacher-trackers":
      return <TeacherTrackers {...props} />;
    case "teacher-feedback":
      return <TeacherFeedback {...props} />;
    case "trackers":
      return <StudentTrackers {...props} />;
    case "trade":
    case "requests":
    case "my-sales":
    case "purchases":
    case "trade-admin":
    case "request-admin":
      return <TradingPages key={props.page} {...props} />;
    case "planner":
      return <WeeklyPlanner {...props} />;
    case "checklist":
      return <AcademicChecklist {...props} />;
    case "weak":
      return <WeakTopics {...props} />;
    case "flashcards":
      return <Flashcards {...props} />;
    case "mistakes":
      return <Mistakes {...props} />;
    case "consultation":
      return (
        <TutorWorkspace session={props.session} navigate={props.navigate} />
      );
    case "progress":
    case "forest":
      return <Progress {...props} />;
    case "assignments":
      return <Assignments {...props} />;
    case "feedback":
      return <Feedback {...props} />;
    case "exam":
      return <Exam {...props} />;
    case "admin":
      return <Admin {...props} />;
    case "publish":
    case "teaching-lessons":
      return <Publish {...props} />;
    default:
      return null;
  }
}
