import {
  BadRequestException,
  ConflictException,
  Injectable,
} from "@nestjs/common";
import { EntityManager, In, IsNull, Not } from "typeorm";
import {
  AcademicTask,
  StudyPlan,
  StudySession,
} from "../academics/academics.model";
import { addDays, timeZone, today, weekday } from "../academics/academic-time";
import {
  CourseSubmission,
  LearningAttempt,
  LearningStar,
} from "../learning/learning.model";
import { LearningStore } from "../learning/learning.store";
import { str } from "../../shared/fields";
import {
  ForestReward,
  forestRules,
  ForestTree,
  species,
  stages,
  StudyForest,
} from "./forest.model";

@Injectable()
export class ForestService {
  constructor(private readonly store: LearningStore) {}

  private async activity(manager: EntityManager, student: string) {
    const plans = await manager.find(StudyPlan, {
      where: { ownerId: student },
      select: ["id"],
    });
    const [attempts, sessions, tasks, submissions, challenges] =
      await Promise.all([
        manager.find(LearningAttempt, {
          where: {
            student,
            resultAt: Not(IsNull()),
            kind: In(["quiz", "exam"]),
          },
          select: ["id", "course", "topic", "kind", "resultAt", "result"],
        }),
        plans.length
          ? manager.find(StudySession, {
              where: {
                planId: In(plans.map(({ id }) => id)),
                status: "completed",
                completedAt: Not(IsNull()),
              },
              select: ["id", "completedAt"],
            })
          : [],
        manager.find(AcademicTask, {
          where: { ownerId: student, completedAt: Not(IsNull()) },
          select: ["id", "completedAt"],
        }),
        manager.find(CourseSubmission, {
          where: { student },
          select: ["assignment", "createdAt"],
          order: { createdAt: "ASC" },
        }),
        manager.find(LearningStar, {
          where: { student, kind: "challenge" },
          select: ["source", "createdAt"],
        }),
      ]);
    const firstSubmissions = new Map<string, Date>();
    for (const row of submissions)
      if (!firstSubmissions.has(row.assignment))
        firstSubmissions.set(row.assignment, row.createdAt);
    return [
      ...attempts.flatMap((attempt) =>
        !attempt.resultAt ||
        !attempt.result ||
        attempt.result.outcomes.every((outcome) => outcome === "skipped")
          ? []
          : [
              {
                id:
                  attempt.kind +
                  ":" +
                  attempt.course +
                  ":" +
                  (attempt.topic ?? ""),
                at: attempt.resultAt,
              },
            ],
      ),
      ...sessions.map((row) => ({
        id: "study:" + row.id,
        at: row.completedAt!,
      })),
      ...tasks.map((row) => ({ id: "task:" + row.id, at: row.completedAt! })),
      ...[...firstSubmissions].map(([assignment, at]) => ({
        id: "assignment:" + assignment,
        at,
      })),
      ...challenges.map((row) => ({ id: row.source, at: row.createdAt })),
    ];
  }

  private async state(
    manager: EntityManager,
    student: string,
    zoneInput: unknown,
  ) {
    let forest = await manager.findOneBy(StudyForest, { student });
    if (!forest) {
      forest = manager.create(StudyForest, {
        student,
        timezone: timeZone(zoneInput ?? "Asia/Dhaka"),
      });
      await manager.save(forest);
    }
    const zone = forest.timezone;
    const days = new Map<string, Set<string>>();
    const current = today(zone);
    for (const event of await this.activity(manager, student)) {
      const date = today(zone, event.at);
      if (date > current) continue;
      const events = days.get(date) ?? new Set<string>();
      events.add(event.id);
      days.set(date, events);
    }
    const rewards = await manager.findBy(ForestReward, { student });
    const known = new Set(rewards.map((row) => row.key));
    const additions: ForestReward[] = [];
    const earn = (
      key: string,
      day: string,
      reason: string,
      values: { seeds: number; growth: number },
    ) => {
      if (known.has(key)) return;
      known.add(key);
      additions.push(
        manager.create(ForestReward, {
          student,
          key,
          day,
          reason,
          seeds: values.seeds,
          growth: values.growth,
        }),
      );
    };
    const activeDays = new Set([
      ...days.keys(),
      ...rewards
        .filter((row) => row.key.startsWith("day:"))
        .map((row) => row.day),
    ]);
    const byWeek = new Map<string, number>();
    let longest = 0;
    let run = 0;
    let last = "";
    for (const date of [...activeDays].sort()) {
      earn("day:" + date, date, "Daily learning activity", forestRules.daily);
      if ((days.get(date)?.size ?? 0) >= forestRules.dailyGoal.activities)
        earn(
          "goal:" + date,
          date,
          "Daily goal completed",
          forestRules.dailyGoal,
        );
      const week = addDays(date, -weekday(date));
      const count = (byWeek.get(week) ?? 0) + 1;
      byWeek.set(week, count);
      if (count === forestRules.weeklyGoal.days)
        earn(
          "week:" + week,
          date,
          "Weekly goal completed",
          forestRules.weeklyGoal,
        );
      run = last && addDays(last, 1) === date ? run + 1 : 1;
      last = date;
      longest = Math.max(longest, run);
      for (const milestone of forestRules.milestones)
        if (run === milestone.days)
          earn(
            "milestone:" + milestone.days,
            date,
            milestone.days + "-day streak milestone",
            milestone,
          );
    }
    if (additions.length) {
      for (let i = 0; i < additions.length; i += 200)
        await manager.insert(ForestReward, additions.slice(i, i + 200));
      rewards.push(...additions);
    }
    const trees = await manager.find(ForestTree, {
      where: { student },
      order: { plot: "ASC" },
    });
    const balance =
      rewards.reduce((sum, row) => sum + row.seeds, 0) -
      trees.reduce((sum, row) => sum + row.spent, 0);
    const growth = rewards.reduce((sum, row) => sum + row.growth, 0);
    return {
      timezone: zone,
      balance,
      growth,
      longest,
      streak: last >= addDays(current, -1) ? run : 0,
      daily: days.get(current)?.size ?? 0,
      weekly: byWeek.get(addDays(current, -weekday(current))) ?? 0,
      rewards: rewards
        .sort((a, b) => b.day.localeCompare(a.day))
        .slice(0, 40)
        .map(({ key, day, reason, seeds, growth }) => ({
          key,
          day,
          reason,
          seeds,
          growth,
        })),
      trees,
    };
  }

  private view(state: Awaited<ReturnType<ForestService["state"]>>) {
    return {
      ...state,
      stages,
      rules: forestRules,
      species: species.map((item) => ({
        ...item,
        locked: state.longest < item.unlock,
      })),
      trees: state.trees.map((tree) => {
        const plant = species.find((item) => item.id === tree.species)!;
        const growth = state.growth - tree.growthAtPlanting;
        const stage = plant.thresholds.reduce(
          (result, threshold, level) => (growth >= threshold ? level : result),
          0,
        );
        return {
          id: tree.id,
          species: tree.species,
          plot: tree.plot,
          plantedAt: tree.plantedAt,
          growth,
          stage,
          next: plant.thresholds[stage + 1] ?? null,
          spent: tree.spent,
        };
      }),
    };
  }

  private run<T>(
    student: string,
    action: (manager: EntityManager) => Promise<T>,
  ) {
    return this.store.db.transaction("READ COMMITTED", async (manager) => {
      await this.store.lock(manager, student);
      return action(manager);
    });
  }

  async get(student: string, zone: unknown) {
    return this.run(student, async (manager) =>
      this.view(await this.state(manager, student, zone)),
    );
  }

  async plant(student: string, id: unknown, requestInput: unknown) {
    const plant = species.find((item) => item.id === id);
    if (!plant) throw new BadRequestException("Choose a tree species.");
    const request = str(requestInput, 60);
    if (!/^[a-zA-Z0-9-]{16,60}$/.test(request))
      throw new BadRequestException("Enter a valid planting request.");
    return this.run(student, async (manager) => {
      const state = await this.state(manager, student, undefined);
      const previous = state.trees.find((tree) => tree.request === request);
      if (previous) {
        if (previous.species !== plant.id)
          throw new ConflictException(
            "That planting request has already been used.",
          );
        return this.view(state);
      }
      if (state.longest < plant.unlock)
        throw new BadRequestException("This species is still locked.");
      if (state.balance < plant.seeds)
        throw new BadRequestException("You need more seeds for this tree.");
      const tree = await manager.save(ForestTree, {
        student,
        request,
        species: plant.id,
        plot: state.trees.length,
        spent: plant.seeds,
        growthAtPlanting: state.growth,
      });
      return this.view({
        ...state,
        balance: state.balance - plant.seeds,
        trees: [...state.trees, tree],
      });
    });
  }
}
