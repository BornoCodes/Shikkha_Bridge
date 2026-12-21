import type { Props } from "./page-props";
import { LessonView } from "../features/lessons/LessonView";
import { Publish } from "../features/lessons/Publish";
import { Marketplace } from "../features/marketplace/Marketplace";
import { WeeklyPlanner } from "../features/academics/WeeklyPlanner";
import { AcademicChecklist } from "../features/academics/AcademicChecklist";
import { ExamSimulator } from "../features/learning/ExamSetup";
import {
  LearningProgress,
  ProgressView,
} from "../features/learning/LearningProgress";
import {
  LearningMistakes,
  LearningWeak,
} from "../features/learning/LearningReview";
import { MyStars } from "../features/learning/MyStars";
import { TeachingTools } from "../features/learning/TeachingTools";
import {
  StudentFeedback,
  TutorProfileReviews,
  TeacherFeedback,
  ReviewModeration,
} from "../features/learning/TutorReviews";
import { Flashcards } from "../features/study/Flashcards";
import { Admin } from "../features/moderation/Admin";
import { LessonCatalog } from "../features/lessons/LessonCatalog";
import { Progress } from "../features/workspace/Progress";
import { Assignments } from "../features/study/Assignments";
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
    case "trade":
    case "requests":
    case "my-sales":
    case "purchases":
    case "wallet":
    case "trade-admin":
    case "request-admin":
      return <TradingPages key={props.page} {...props} />;
    case "planner":
      return <WeeklyPlanner {...props} />;
    case "checklist":
      return <AcademicChecklist {...props} />;
    case "weak":
      return <LearningWeak {...props} />;
    case "flashcards":
      return <Flashcards {...props} />;
    case "mistakes":
      return <LearningMistakes {...props} />;
    case "consultation":
      return (
        <TutorWorkspace session={props.session} navigate={props.navigate} />
      );
    case "progress":
      return <LearningProgress {...props} />;
    case "stars":
      return <MyStars {...props} />;
    case "forest":
      return <Progress {...props} />;
    case "assignments":
      return props.session ? (
        <div className="page-stack">
          <ProgressView
            token={props.session.token}
            catalog={props.catalog}
            navigate={props.navigate}
            assignmentsOnly
          />
          <details className="panel">
            <summary>Lesson-generated assignments</summary>
            <Assignments {...props} />
          </details>
        </div>
      ) : (
        <Assignments {...props} />
      );
    case "feedback":
      return <StudentFeedback {...props} />;
    case "exam":
      return <ExamSimulator {...props} />;
    case "class-trackers":
      return <TeachingTools {...props} />;
    case "teacher-feedback":
      return <TeacherFeedback {...props} />;
    case "feedback-review":
      return <ReviewModeration {...props} />;
    case "tutor-reviews":
      return <TutorProfileReviews {...props} />;
    case "admin":
      return <Admin {...props} />;
    case "publish":
    case "teaching-lessons":
      return <Publish {...props} />;
    default:
      return null;
  }
}
