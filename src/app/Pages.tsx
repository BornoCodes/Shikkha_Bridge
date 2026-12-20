import type { Props } from "./page-props";
import { LessonView } from "../features/lessons/LessonView";
import { Publish } from "../features/lessons/Publish";
import { Marketplace } from "../features/marketplace/Marketplace";
import { Planner } from "../features/workspace/Planner";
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
    case "planner":
    case "checklist":
      return <Planner {...props} />;
    case "weak":
      return <WeakTopics {...props} />;
    case "flashcards":
      return <Flashcards {...props} />;
    case "mistakes":
      return <Mistakes {...props} />;
    case "consultation":
      return <TutorWorkspace session={props.session} />;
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
