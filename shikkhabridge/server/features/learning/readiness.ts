import { EntityManager } from "typeorm";
import { CourseInfo, day } from "./learning.store";
import { ExamSettings, LearningAttempt, TopicProgress } from "./learning.model";

export const overall = (topics: TopicProgress[]) => {
  const rated = topics.filter((topic) => topic.score !== null);
  return rated.length
    ? Math.round(
        rated.reduce((sum, topic) => sum + topic.score! * topic.weight, 0) /
          rated.reduce((sum, topic) => sum + topic.weight, 0),
      )
    : null;
};

export async function evidence(
  manager: EntityManager,
  student: string,
  course: string,
) {
  return manager
    .getRepository(LearningAttempt)
    .createQueryBuilder("attempt")
    .addSelect("attempt.paper")
    .where(
      "attempt.student = :student AND attempt.course = :course AND attempt.resultAt IS NOT NULL",
      { student, course },
    )
    .orderBy("attempt.resultAt", "DESC")
    .take(160)
    .getMany();
}

export function readiness(
  course: CourseInfo,
  settings: ExamSettings,
  weights: Record<string, number>,
  attempts: LearningAttempt[],
) {
  const now = Date.now();
  const topics: TopicProgress[] = settings.topics.map((index) => {
    let previous = new Map<string, boolean>();
    const samples: { date: Date; percent: number; factor: number }[] = [];
    for (const attempt of attempts.slice().reverse()) {
      const rows = attempt.paper.flatMap((item, i) =>
        item.topic === index
          ? [
              {
                key: item.key,
                correct: attempt.result!.outcomes[i] === "correct",
                skipped: attempt.result!.outcomes[i] === "skipped",
              },
            ]
          : [],
      );
      if (!rows.length) continue;
      for (const row of rows)
        if (!row.skipped) previous.set(row.key, row.correct);
      const date = attempt.resultAt!;
      samples.push({
        date,
        percent: Math.round(
          (100 * rows.filter((row) => row.correct).length) / rows.length,
        ),
        factor: 1 / (1 + Math.max(0, (now - date.getTime()) / day) / 14),
      });
    }
    const count = samples.length;
    const errors = [...previous.values()].filter((correct) => !correct).length;
    const latest = samples.at(-1);
    const earliest = samples.at(-Math.min(4, count));
    const trend = latest && earliest ? latest.percent - earliest.percent : 0;
    const inactive = latest
      ? Math.min(
          15,
          Math.max(0, ((now - latest.date.getTime()) / day - 14) * 0.6),
        )
      : 0;
    const weighted = count
      ? samples.reduce((n, sample) => n + sample.percent * sample.factor, 0) /
        samples.reduce((n, sample) => n + sample.factor, 0)
      : 0;
    const score =
      count < 2
        ? null
        : Math.round(
            Math.max(
              0,
              Math.min(
                100,
                weighted + trend * 0.12 - Math.min(20, 2 * errors) - inactive,
              ),
            ),
          );
    return {
      index,
      title: course.segments[index].title,
      weight: weights[String(index)] ?? 1,
      score,
      attempts: count,
      confidence:
        count < 2
          ? "Not enough data"
          : count < 4
            ? "Limited evidence"
            : "Established",
      trend,
      errors,
      minutes: 0,
      samples: samples
        .slice(-12)
        .map(({ date, percent }) => ({ date, percent })),
    };
  });
  const budget = topics.reduce((sum, topic) => sum + priority(topic), 0);
  let allocated = 0;
  for (const topic of topics) {
    topic.minutes = Math.floor(
      (settings.preparation * priority(topic)) / budget,
    );
    allocated += topic.minutes;
  }
  const ranked = topics.slice().sort((a, b) => priority(b) - priority(a));
  for (let offset = 0; offset < settings.preparation - allocated; offset++)
    ranked[offset % ranked.length].minutes++;
  return topics;
}

export function priority(topic: TopicProgress) {
  return (
    topic.weight *
    (topic.score === null ? 0.7 : 0.2 + (100 - topic.score) / 100)
  );
}
