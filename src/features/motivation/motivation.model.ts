export type MotivationRulesConfig = {
  lectureSegment: number;
  quiz70Bonus: number;
  quiz90Bonus: number;
  firstAttemptBonus: number;
  assignment: number;
  assignmentHighGradeBonus: number;
  attendance: number;
  mistakeMastered: number;
  mockExam: number;
  dailyStreak: number;
  streak7Bonus: number;
  streak14Bonus: number;
  streak30Bonus: number;
  feedback: number;
  helpOthers: number;
  dailyRepeatableCap: number;
  teacherDailyBonusCap: number;
  leaderboardEnabled: boolean;
};

export type StarTransactionItem = {
  id: string;
  amount: number;
  source: string;
  reason: string;
  eventKey: string;
  createdAt: string;
};

export type LeaderboardEntry = {
  rank: number;
  studentId: string;
  name: string;
  allTime: number;
  weekly: number;
  level: string;
  isMe: boolean;
};

export type ClassChallengeItem = {
  id: string;
  teacherName: string;
  title: string;
  description: string;
  rewardStars: number;
  dueDate: string;
  completedStudentIds: string[];
  createdAt: string;
};

export type StudentMotivationData = {
  totalStars: number;
  level: string;
  nextLevel: string | null;
  starsToNext: number;
  progressPct: number;
  justLeveledUp: boolean;
  message: string;
  streak: {
    current: number;
    longest: number;
    freezeDaysRemaining: number;
    activeDates: string[];
  };
  leaderboardOptIn: boolean;
  leaderboardEnabled: boolean;
  leaderboard: {
    allTime: LeaderboardEntry[];
    weekly: LeaderboardEntry[];
    myAllTimeRank: number | null;
    myWeeklyRank: number | null;
  };
  breakdown: Record<string, number>;
  weeklyTrend: Array<{ label: string; stars: number }>;
  monthlyTrend: Array<{ label: string; stars: number }>;
  todaysGoals: Array<{
    id: string;
    title: string;
    rewardStars: number;
    completed: boolean;
  }>;
  badges: Array<{
    id: string;
    name: string;
    description: string;
    earned: boolean;
  }>;
  challenges: ClassChallengeItem[];
  history: StarTransactionItem[];
};

export type TeacherMotivationData = {
  classTotalStars: number;
  avgWeeklyStars: number;
  studentCount: number;
  teacherDailyBonusCap: number;
  students: Array<{
    studentId: string;
    name: string;
    email: string;
    totalStars: number;
    level: string;
    thisWeekStars: number;
    deltaStars: number;
    streak: number;
  }>;
  mostImproved: Array<{
    studentId: string;
    name: string;
    thisWeekStars: number;
    deltaStars: number;
  }>;
  fallingActivity: Array<{
    studentId: string;
    name: string;
    thisWeekStars: number;
    deltaStars: number;
    streak: number;
  }>;
  challenges: ClassChallengeItem[];
};

