import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { Between, In, EntityManager } from "typeorm";
import { Account } from "../accounts/accounts.model";
import { Workspace } from "../workspace/workspace.model";
import { str } from "../../shared/fields";
import {
  choice,
  dateTime,
  day,
  integer,
  LearningStore,
  minute,
} from "./learning.store";
import {
  AttendanceLeave,
  AttendanceRecord,
  attendanceStatuses,
  ClassMeeting,
  CourseAssignment,
  CourseDraft,
  CourseEnrollment,
  CourseSubmission,
  Input,
  LearningAttempt,
  LearningAudit,
  LearningCourse,
  LearningStar,
} from "./learning.model";

export function pdf(value: unknown) {
  if (!value) return null;
  const file = str(value, 700000);
  if (
    !/^JVBERi0[A-Za-z0-9+/]*={0,2}$/.test(file) ||
    Buffer.from(file, "base64").toString("base64") !== file
  )
    throw new BadRequestException("Choose a PDF file under 500 KB.");
  return file;
}
const percent = (part: number, total: number) =>
  total ? Math.round((part * 100) / total) : null;
const mean = (items: number[]) =>
  items.length
    ? Math.round(items.reduce((a, b) => a + b, 0) / items.length)
    : null;

@Injectable()
export class TrackersService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private processing = false;
  private log = new Logger(TrackersService.name);
  onModuleInit() {
    this.timer = setInterval(() => void this.reminders(), 60_000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }

  constructor(private readonly store: LearningStore) {}

  private async reminders() {
    if (this.processing) return;
    this.processing = true;
    try {
      const db = this.store.db.manager,
        now = Date.now();
      const assignments = await db.findBy(CourseAssignment, {
        due: Between(new Date(now - 2 * day), new Date(now + 2 * day)),
      });
      for (const item of assignments) {
        const remaining = item.due.getTime() - now,
          stage =
            remaining < 0
              ? "overdue"
              : remaining <= 6 * 60 * minute
                ? "6h"
                : "48h";
        const [members, submissions] = await Promise.all([
          db.findBy(CourseEnrollment, { course: item.course }),
          db.findBy(CourseSubmission, { assignment: item.id }),
        ]);
        const submitted = new Set(submissions.map((row) => row.student));
        for (const member of members)
          if (!submitted.has(member.student))
            await this.store.notice(
              db,
              member.student,
              "assignment:" + item.id + ":" + stage,
              item.title +
                (stage === "overdue" ? " is overdue." : " is due soon."),
              "progress",
            );
      }
    } catch {
      this.log.error("Assignment reminders failed and will retry.");
    } finally {
      this.processing = false;
    }
  }

  async courses(student: string) {
    const rows = await this.store.db.manager.findBy(CourseEnrollment, {
      student,
    });
    const courses = await Promise.all(
      rows.map(async (row) => {
        try {
          const { id, title, subject } = await this.store.course(row.course);
          return { id, title, subject };
        } catch (error) {
          if (error instanceof NotFoundException) return null;
          throw error;
        }
      }),
    );
    return courses.filter((item) => item !== null);
  }

  async policy(teacher: string, course: string, input: Input) {
    await this.store.owned(course, teacher);
    const data = await this.store.course(course);
    const weights: Record<string, number> = {};
    if (input.weights && typeof input.weights === "object") {
      for (const [key, value] of Object.entries(input.weights)) {
        if (!/^\d+$/.test(key)) throw new BadRequestException("Invalid topic.");
        integer(Number(key), 0, data.segments.length - 1, "Topic");
        const weight = integer(value, 0, 100, "Syllabus weight");
        weights[key] = weight;
      }
      if (!Object.values(weights).some((value) => value > 0))
        throw new BadRequestException(
          "Choose at least one official syllabus topic.",
        );
    }
    const progress = input.progressWeights;
    if (
      !Array.isArray(progress) ||
      progress.length !== 4 ||
      progress.some(
        (value) => integer(value, 0, 100, "Tracker weight") !== value,
      ) ||
      progress.reduce((a, b) => a + b, 0) !== 100
    )
      throw new BadRequestException("Tracker weights must add up to 100%.");
    const existing = await this.store.policy(course);
    const quizDue: Record<string, string> = {};
    if (input.quizDue && typeof input.quizDue === "object") {
      for (const [index, value] of Object.entries(input.quizDue)) {
        if (!/^\d+$/.test(index))
          throw new BadRequestException("Invalid quiz topic.");
        integer(Number(index), 0, data.segments.length - 1, "Quiz topic");
        if (value) quizDue[index] = dateTime(value).toISOString();
      }
    }
    return this.store.db.manager.save(LearningCourse, {
      id: course,
      weights,
      progressWeights: progress,
      quizDue: input.quizDue === undefined ? existing.quizDue : quizDue,
      minimum: integer(input.minimum, 0, 100, "Minimum attendance"),
      atRisk: integer(input.atRisk, 0, 100, "At-risk threshold"),
    });
  }

  async attendanceSession(teacher: string, course: string, input: Input) {
    await this.store.owned(course, teacher);
    return this.store.db.manager.save(ClassMeeting, {
      course,
      title: str(input.title, 120),
      when: dateTime(input.when),
      minutes: integer(input.minutes ?? 60, 5, 480, "Session minutes"),
    });
  }

  async markAttendance(
    teacher: string,
    course: string,
    meeting: string,
    input: Input,
  ) {
    await this.store.owned(course, teacher);
    const db = this.store.db.manager;
    if (!(await db.existsBy(ClassMeeting, { id: meeting, course })))
      throw new NotFoundException("Attendance session not found.");
    const session = await db.findOneByOrFail(ClassMeeting, {
      id: meeting,
      course,
    });
    if (session.when > new Date())
      throw new ConflictException(
        "Record attendance after this session begins.",
      );
    const members = await db.findBy(CourseEnrollment, { course });
    const set =
      input.all === true
        ? members.map((row) => ({
            student: row.student,
            status: "present" as const,
          }))
        : [
            {
              student: str(input.student, 36),
              status: choice(
                input.status,
                attendanceStatuses,
                "attendance status",
              ),
            },
          ];
    if (
      set.some(
        (row) => !members.some((member) => member.student === row.student),
      )
    )
      throw new BadRequestException("Only enrolled students can be marked.");
    set.sort((a, b) => a.student.localeCompare(b.student));
    return this.store.db.transaction("READ COMMITTED", async (manager) => {
      for (const row of set) {
        await this.store.lock(manager, row.student);
        const before = await manager.findOneBy(AttendanceRecord, {
          meeting,
          student: row.student,
        });
        if (before?.status === row.status) continue;
        await manager.save(AttendanceRecord, { meeting, ...row });
        await manager.insert(LearningAudit, {
          course,
          actor: teacher,
          student: row.student,
          target: meeting,
          kind: "attendance",
          change: { before: before?.status ?? null, after: row.status },
        });
        if (row.status === "present") {
          await this.store.streak(manager, row.student);
          await this.store.award(
            manager,
            row.student,
            "attendance:" + meeting,
            "attendance",
            "Attended " + session.title,
          );
          await this.store.challenges(
            manager,
            row.student,
            course,
            "attendance",
          );
        }
        if (row.status === "absent") {
          const { minimum } = await this.store.policy(course, manager);
          const score = await this.attendanceSummary(
            manager,
            row.student,
            course,
          );
          if (score.rate !== null && score.rate < minimum)
            await this.store.notice(
              manager,
              row.student,
              "attendance-warning:" + meeting,
              "Attendance in this course is below " + minimum + "%.",
              "progress",
            );
        }
      }
      return { ok: true };
    });
  }

  async leave(student: string, meeting: string, input: Input) {
    const db = this.store.db.manager,
      session = await db.findOneBy(ClassMeeting, { id: meeting });
    if (!session) throw new NotFoundException("Attendance session not found.");
    await this.store.enrolled(session.course, student);
    return this.store.db.transaction("READ COMMITTED", async (manager) => {
      await this.store.lock(manager, student);
      const current = await manager.findOneBy(AttendanceLeave, {
        meeting,
        student,
      });
      if (current?.decision === "approved")
        throw new ConflictException("This request is already approved.");
      await manager.save(AttendanceLeave, {
        meeting,
        student,
        reason: str(input.reason, 1200),
        proof: pdf(input.proof),
        decision: "pending",
      });
      return { ok: true };
    });
  }

  async decideLeave(
    teacher: string,
    course: string,
    meeting: string,
    student: string,
    approve: boolean,
  ) {
    await this.store.owned(course, teacher);
    const session = await this.store.db.manager.findOneBy(ClassMeeting, {
      id: meeting,
      course,
    });
    if (!session) throw new NotFoundException("Attendance session not found.");
    return this.store.db.transaction("READ COMMITTED", async (manager) => {
      await this.store.lock(manager, student);
      const request = await manager.findOneBy(AttendanceLeave, {
        meeting,
        student,
      });
      if (!request || request.decision !== "pending")
        throw new NotFoundException("Leave request not found.");
      await manager.update(
        AttendanceLeave,
        { meeting, student },
        { decision: approve ? "approved" : "rejected" },
      );
      if (approve) {
        const prior = await manager.findOneBy(AttendanceRecord, {
          meeting,
          student,
        });
        await manager.save(AttendanceRecord, {
          meeting,
          student,
          status: "excused",
        });
        await manager.insert(LearningAudit, {
          course,
          actor: teacher,
          student,
          kind: "attendance",
          target: meeting,
          change: { before: prior?.status ?? null, after: "excused" },
        });
      }
      return { ok: true };
    });
  }

  async assignment(teacher: string, course: string, input: Input) {
    await this.store.owned(course, teacher);
    const due = dateTime(input.due),
      attachment = pdf(input.attachment);
    if (due <= new Date())
      throw new BadRequestException("Choose a future assignment deadline.");
    const saved = await this.store.db.manager.save(CourseAssignment, {
      course,
      title: str(input.title, 120),
      description: str(input.description, 3000),
      due,
      marks: integer(input.marks, 1, 200, "Marks"),
      allowLate: input.allowLate === true,
      attachment,
      hasAttachment: !!attachment,
    });
    return { id: saved.id };
  }

  async file(student: string, id: string) {
    const item = await this.store.db
      .getRepository(CourseAssignment)
      .createQueryBuilder("a")
      .addSelect("a.attachment")
      .where("a.id=:id", { id })
      .getOne();
    if (!item?.attachment) throw new NotFoundException("Attachment not found.");
    await this.store.enrolled(item.course, student);
    return { pdf: item.attachment };
  }

  async submit(student: string, id: string, input: Input, draft: boolean) {
    const assignment = await this.store.db.manager.findOneBy(CourseAssignment, {
      id,
    });
    if (!assignment) throw new NotFoundException("Assignment not found.");
    await this.store.enrolled(assignment.course, student);
    const text = str(input.text, 12000, false),
      attachment = draft ? null : pdf(input.attachment);
    if (!text && !attachment)
      throw new BadRequestException(
        "Enter a written response or attach a PDF.",
      );
    return this.store.db.transaction("READ COMMITTED", async (manager) => {
      await this.store.lock(manager, student);
      const late = Date.now() > assignment.due.getTime();
      if (late && !assignment.allowLate)
        throw new ConflictException("This assignment has closed.");
      if (draft) {
        await manager.save(CourseDraft, { assignment: id, student, text });
        return { ok: true };
      }
      const entry = await manager.save(CourseSubmission, {
        assignment: id,
        student,
        text,
        attachment,
        hasAttachment: !!attachment,
        late,
      });
      await this.store.streak(manager, student);
      if (!late) {
        await this.store.award(
          manager,
          student,
          "assignment:" + id,
          "assignment",
          "Submitted " + assignment.title + " on time",
        );
        await this.store.challenges(
          manager,
          student,
          assignment.course,
          "assignment",
        );
      }
      return { id: entry.id };
    });
  }

  async grade(teacher: string, course: string, id: string, input: Input) {
    await this.store.owned(course, teacher);
    const db = this.store.db.manager;
    const row = await db.findOneBy(CourseSubmission, { id });
    if (!row) throw new NotFoundException("Submission not found.");
    const task = await db.findOneBy(CourseAssignment, {
      id: row.assignment,
      course,
    });
    if (!task) throw new NotFoundException("Submission not found.");
    const score = integer(input.score, 0, task.marks, "Score"),
      feedback = str(input.feedback, 2000, false);
    return this.store.db.transaction("READ COMMITTED", async (manager) => {
      await this.store.lock(manager, row.student);
      const previous = await manager.findOneByOrFail(CourseSubmission, { id });
      await manager.update(CourseSubmission, id, { score, feedback });
      await manager.insert(LearningAudit, {
        course,
        actor: teacher,
        student: row.student,
        kind: "grade",
        target: id,
        change: { before: previous.score, after: score, feedback },
      });
      if (score / task.marks >= 0.9)
        await this.store.award(
          manager,
          row.student,
          "grade:" + task.id,
          "quizHigh",
          "High assignment grade",
        );
      await this.store.notice(
        manager,
        row.student,
        "grade:" + id,
        "Graded assignment: " + task.title,
        "progress",
      );
      return { ok: true };
    });
  }

  async submissionFile(teacher: string, course: string, id: string) {
    await this.store.owned(course, teacher);
    const record = await this.store.db
      .getRepository(CourseSubmission)
      .createQueryBuilder("s")
      .addSelect("s.attachment")
      .innerJoin(CourseAssignment, "a", "a.id=s.assignment")
      .where("s.id=:id AND a.course=:course", { id, course })
      .getOne();
    if (!record?.attachment)
      throw new NotFoundException("Submission PDF not found.");
    return { pdf: record.attachment };
  }

  private async attendanceSummary(
    manager: EntityManager,
    student: string,
    course: string,
  ) {
    const meetings = await manager.findBy(ClassMeeting, { course });
    const held = meetings.filter((item) => item.when <= new Date());
    const records = await manager.findBy(AttendanceRecord, {
      student,
      meeting: In(held.map((item) => item.id)),
    });
    const tally = (status: string) =>
      records.filter((item) => item.status === status).length;
    const attended = tally("present") + tally("late"),
      missed = tally("absent"),
      excused = tally("excused");
    return {
      meetings: held,
      records,
      held: held.length,
      attended,
      missed,
      excused,
      rate: percent(attended, attended + missed),
    };
  }

  async progress(
    student: string,
    courseId: string,
    compare = true,
    reminder = true,
  ) {
    const course = await this.store.course(courseId);
    await this.store.enrolled(course.id, student);
    const db = this.store.db.manager;
    const [attendance, policy, history, assignments, workspace] =
      await Promise.all([
        this.attendanceSummary(db, student, courseId),
        this.store.policy(courseId),
        db.find(LearningAttempt, {
          where: { student, course: courseId, kind: "quiz" },
          order: { createdAt: "DESC" },
          take: 400,
        }),
        db.find(CourseAssignment, {
          where: { course: courseId },
          order: { due: "ASC" },
        }),
        db.findOneBy(Workspace, { id: student }),
      ]);
    const [submissions, drafts, leave] = await Promise.all([
      db.find(CourseSubmission, {
        where: { student, assignment: In(assignments.map((row) => row.id)) },
        order: { createdAt: "DESC" },
      }),
      db.findBy(CourseDraft, {
        student,
        assignment: In(assignments.map((row) => row.id)),
      }),
      db.findBy(AttendanceLeave, {
        student,
        meeting: In(attendance.meetings.map((row) => row.id)),
      }),
    ]);
    const now = Date.now();
    const assignmentRows = assignments.map((item) => {
      const history = submissions.filter((row) => row.assignment === item.id);
      const latest = history[0],
        draft = drafts.find((row) => row.assignment === item.id)?.text;
      const status = latest
        ? latest.score !== null
          ? "Graded"
          : latest.late
            ? "Late"
            : "Submitted"
        : item.due.getTime() < now
          ? "Overdue"
          : draft
            ? "In Progress"
            : "Not Started";
      return { ...item, history, draft, status };
    });
    if (reminder)
      for (const item of assignmentRows)
        if (
          item.status === "Overdue" ||
          item.status === "Not Started" ||
          item.status === "In Progress"
        ) {
          const remaining = item.due.getTime() - now;
          const stage =
            remaining < 0
              ? "overdue"
              : remaining <= 6 * 60 * minute
                ? "6h"
                : remaining <= 2 * day
                  ? "48h"
                  : null;
          if (stage)
            await this.store.notice(
              db,
              student,
              "assignment:" + item.id + ":" + stage,
              item.title +
                (stage === "overdue" ? " is overdue." : " is due soon."),
              "progress",
            );
        }
    const attempts = history.filter((item) => item.result);
    const quizzes = attempts.map((item) => ({
      id: item.id,
      topic: item.topic!,
      score: item.result!.score,
      marks: item.result!.marks,
      date: item.resultAt,
      percent: percent(item.result!.score, item.result!.marks)!,
    }));
    const raw = workspace?.data?.lessonPositions;
    const positions =
      raw && typeof raw === "object"
        ? Object.entries(raw).flatMap(([key, value]) => {
            if (
              !key.startsWith(courseId + ":") ||
              !value ||
              typeof value !== "object"
            )
              return [];
            const item = value as {
              time?: unknown;
              seconds?: unknown;
              at?: unknown;
            };
            const index = Number(key.slice(courseId.length + 1)),
              segment = course.segments[index];
            if (
              !segment ||
              !Number.isInteger(index) ||
              typeof item.time !== "number" ||
              !Number.isFinite(item.time) ||
              item.time < (segment.start ?? 0) ||
              (segment.end !== undefined && item.time >= segment.end)
            )
              return [];
            return [
              {
                index,
                time: Math.floor(item.time),
                seconds:
                  typeof item.seconds === "number"
                    ? Math.min(43200, Math.max(0, item.seconds))
                    : 0,
                at:
                  typeof item.at === "number" && Number.isFinite(item.at)
                    ? Math.min(now, item.at)
                    : 0,
              },
            ];
          })
        : [];
    const lectures = course.segments.map((item, index) => {
      const prior = quizzes.filter((row) => row.topic === index);
      const complete = prior.some((row) => row.percent >= 50);
      const started =
        prior.length > 0 ||
        history.some((row) => row.topic === index) ||
        positions.some((row) => row.index === index);
      return {
        index,
        title: item.title,
        start: item.start ?? 0,
        end: item.end ?? null,
        quizDue: policy.quizDue?.[index] ?? null,
        status: complete
          ? "Completed"
          : started
            ? "In Progress"
            : "Not Started",
        average: mean(prior.map((row) => row.percent)),
        attempts: prior.length,
      };
    });
    const lectureRate = percent(
      lectures.filter((row) => row.status === "Completed").length,
      lectures.length,
    );
    const components = [
      attendance.rate,
      mean(quizzes.map((row) => row.percent)),
      percent(
        assignmentRows.filter((item) => item.history.length).length,
        assignmentRows.length,
      ),
      lectureRate,
    ];
    const totalWeight = policy.progressWeights.reduce(
      (sum, weight, index) => sum + (components[index] === null ? 0 : weight),
      0,
    );
    const score = totalWeight
      ? Math.round(
          policy.progressWeights.reduce(
            (sum, weight, index) => sum + (components[index] ?? 0) * weight,
            0,
          ) / totalWeight,
        )
      : null;
    const deficit =
      policy.minimum === 100
        ? attendance.missed > 0
          ? null
          : 0
        : Math.max(
            0,
            Math.ceil(
              (policy.minimum * (attendance.attended + attendance.missed) -
                100 * attendance.attended) /
                (100 - policy.minimum),
            ),
          );
    let classAverage: number | null = null;
    if (compare) {
      const all = await db.findBy(LearningAttempt, {
        course: courseId,
        kind: "quiz",
        student: In(
          (await db.findBy(CourseEnrollment, { course: courseId })).map(
            (row) => row.student,
          ),
        ),
      });
      const other = all.filter(
        (item) => item.student !== student && item.result,
      );
      if (new Set(other.map((item) => item.student)).size >= 3)
        classAverage = mean(
          other.map((item) => percent(item.result!.score, item.result!.marks)!),
        );
    }
    const resume = positions.sort((left, right) => right.at - left.at)[0];
    const last =
      resume?.index ??
      history[0]?.topic ??
      lectures.find((item) => item.status !== "Completed")?.index ??
      0;
    const recent = [
      ...new Set(quizzes.map((row) => row.date?.toISOString().slice(0, 10))),
    ];
    let streak = 0;
    const anchor = recent.includes(new Date(now).toISOString().slice(0, 10))
      ? now
      : now - day;
    while (
      recent.includes(
        new Date(anchor - streak * day).toISOString().slice(0, 10),
      )
    )
      streak++;
    return {
      course: { id: course.id, title: course.title },
      score,
      minimum: policy.minimum,
      classAverage,
      deficit,
      attendance: {
        ...attendance,
        leave: leave.map(({ meeting, decision }) => ({ meeting, decision })),
      },
      quizzes,
      lectureRate,
      lectures,
      assignments: assignmentRows,
      components,
      last,
      resumeAt: resume?.time ?? null,
      playbackMinutes: Math.round(
        positions.reduce((sum, item) => sum + item.seconds, 0) / 60,
      ),
      streak,
      scoredVideoMinutes: Math.round(
        lectures
          .filter((item) => item.status === "Completed" && item.end !== null)
          .reduce((sum, item) => sum + item.end! - item.start, 0) / 60,
      ),
    };
  }

  async classView(teacher: string, course: string) {
    await this.store.owned(course, teacher);
    const db = this.store.db.manager;
    const enrollments = await db.findBy(CourseEnrollment, { course });
    const ids = enrollments.map((item) => item.student);
    const [accounts, meetings, policy, assignments, exams] = await Promise.all([
      db.find(Account, { select: ["id", "name"], where: { id: In(ids) } }),
      db.find(ClassMeeting, { where: { course }, order: { when: "DESC" } }),
      this.store.policy(course),
      db.findBy(CourseAssignment, { course }),
      db.findBy(LearningAttempt, { course, student: In(ids), kind: "exam" }),
    ]);
    const leave = await db.findBy(AttendanceLeave, {
      meeting: In(meetings.map((item) => item.id)),
      student: In(ids),
    });
    const students = await Promise.all(
      accounts.map(async (student) => {
        const progress = await this.progress(student.id, course, false, false);
        return {
          id: student.id,
          name: student.name,
          score: progress.score,
          attendance: progress.attendance.rate,
          quiz: progress.components[1],
          assignments: progress.assignments.filter((row) => row.history.length)
            .length,
          lectures: progress.lectures.filter(
            (row) => row.status === "Completed",
          ).length,
          atRisk:
            (progress.attendance.rate !== null &&
              progress.attendance.rate < policy.minimum) ||
            (progress.score !== null && progress.score < policy.atRisk) ||
            progress.assignments.some((row) => row.status === "Overdue"),
          weak: progress.lectures
            .filter((row) => row.average !== null && row.average < 60)
            .map((row) => row.title),
          grades: progress.assignments.flatMap((task) =>
            task.history.map((row) => ({
              ...row,
              title: task.title,
              maximum: task.marks,
            })),
          ),
          attendanceRows: progress.attendance.records,
        };
      }),
    );
    const weak = students.flatMap((item) => item.weak);
    const mock = mean(
      exams
        .filter((item) => item.result)
        .map((item) => percent(item.result!.score, item.result!.marks)!),
    );
    return {
      policy,
      students,
      meetings,
      leave,
      assignments,
      mock,
      weak: [...new Set(weak)]
        .map((topic) => ({
          topic,
          count: weak.filter((item) => item === topic).length,
        }))
        .sort((a, b) => b.count - a.count),
    };
  }

  async audit(teacher: string, course: string) {
    await this.store.owned(course, teacher);
    return this.store.db.manager.find(LearningAudit, {
      where: { course },
      order: { createdAt: "DESC" },
      take: 150,
    });
  }

  async message(teacher: string, course: string, input: Input) {
    await this.store.owned(course, teacher);
    const student = str(input.student, 36),
      text = str(input.message, 210);
    await this.store.enrolled(course, student);
    await this.store.notice(
      this.store.db.manager,
      student,
      "teacher:" + course + ":" + Date.now(),
      text,
      "progress",
    );
    return { ok: true };
  }
}
