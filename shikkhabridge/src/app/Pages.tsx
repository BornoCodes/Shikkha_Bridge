import { lazy, Suspense } from "react";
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
import { LearningWeak } from "../features/learning/LearningReview";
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
import { Assignments } from "../features/study/Assignments";
import { TutorWorkspace } from "../features/tutoring/TutorWorkspace";

import { TradingPages } from "../features/trading/TradingPages";

const MistakeNotebook = lazy(() => import("../features/learning/MistakeNotebook").then(({ MistakeNotebook }) => ({ default: MistakeNotebook })));
const ClassMistakes = lazy(() => import("../features/learning/ClassMistakes").then(({ ClassMistakes }) => ({ default: ClassMistakes })));
const StudyForest = lazy(() => import("../features/forest/Forest").then(({ StudyForest }) => ({ default: StudyForest })));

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
      return <Suspense fallback={<p role="status">Loading Mistake Notebook…</p>}><MistakeNotebook {...props} /></Suspense>;
    case "consultation":
      return (
        <TutorWorkspace session={props.session} navigate={props.navigate} />
      );
    case "progress":
      return <LearningProgress {...props} />;
    case "stars":
      return <MyStars {...props} />;
    case "forest":
      return <Suspense fallback={<p role="status">Loading My Forest…</p>}><StudyForest {...props} /></Suspense>;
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
    case "class-mistakes":
      return <Suspense fallback={<p role="status">Loading Class Mistakes…</p>}><ClassMistakes {...props} /></Suspense>;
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
