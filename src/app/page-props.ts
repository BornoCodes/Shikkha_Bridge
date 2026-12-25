import type { Lesson } from "../features/lessons/lesson.model";
import type { Session } from "../features/accounts/account.model";
import type { State } from "../features/workspace/workspace.model";

export type Props = {
  page: string;
  lessonId: string;
  state: State;
  change: (fn: (data: State) => State) => void;
  navigate: (page: string, id?: string) => void;
  catalog: Lesson[];
  session: Session | null;
  notice: (message: string) => void;
};
