export type Lesson = {
  id: string;
  title: string;
  subject: string;
  teacher: string;
  minutes: number;
  videoUrl?: string;
  color: string;
  segments: Segment[];
};
export type Question = {
  prompt: string;
  options: string[];
  correct: number;
  explanation: string;
  timestamp: number;
};
export type Segment = {
  title: string;
  transcript: string;
  video?: string;
  youtubeId?: string;
  hasAudioSource?: boolean;
  preparation?: "queued" | "processing" | "ready" | "blocked" | "failed";
  preparationMessage?: string;
  quizAvailable?: boolean;
  start?: number;
  end?: number;
  questions?: Question[];
};
export type Attempt = {
  lesson: string;
  segment: number;
  answers: number[];
  score: number;
  questions: Question[];
  completedAt?: string;
};
