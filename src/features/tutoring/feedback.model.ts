export type FeedbackCategories = {
  clarity: number;
  subjectKnowledge: number;
  pace: number;
  engagement: number;
  punctuality: number;
  materials: number;
};

export const CATEGORY_LABELS: Array<[keyof FeedbackCategories, string]> = [
  ["clarity", "Clarity of explanation"],
  ["subjectKnowledge", "Subject knowledge"],
  ["pace", "Pace"],
  ["engagement", "Engagement & interaction"],
  ["punctuality", "Punctuality"],
  ["materials", "Usefulness of materials"],
];

export type PublicReviewItem = {
  id: string;
  tutorName: string;
  lessonId: string;
  lessonTitle: string;
  overallRating: number;
  categories: FeedbackCategories;
  tags: string[];
  comment: string;
  whatWentWrong: string | null;
  anonymous: boolean;
  authorLabel: string;
  isMine: boolean;
  status: string;
  tutorReply: string | null;
  tutorReplyAt: string | null;
  helpfulCount: number;
  markedHelpful: boolean;
  canEdit?: boolean;
  createdAt: string;
};

export type StudentFeedbackData = {
  eligibleLectures: Array<{
    lessonId: string;
    lessonTitle: string;
    tutorName: string;
    alreadyReviewed: boolean;
  }>;
  pendingReminders: Array<{
    lessonId: string;
    lessonTitle: string;
    tutorName: string;
  }>;
  myReviews: PublicReviewItem[];
  availableTags: string[];
  settings: { editWindowHours: number; feedbackWindowDays: number };
};

export type TeacherFeedbackData = {
  tutorName: string;
  averageRating: number;
  reviewCount: number;
  categoryAverages: FeedbackCategories;
  tagSummary: Array<{ tag: string; count: number }>;
  insights: string[];
  reviews: PublicReviewItem[];
};

