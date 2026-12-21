import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { AuthService } from "../accounts/accounts.service";
import { ExamService } from "./exam.service";
import { FeedbackService } from "./feedback.service";
import { integer, LearningStore } from "./learning.store";
import { Input, LearningQuestion } from "./learning.model";
import { MotivationService } from "./motivation.service";
import { QuestionBank } from "./question-bank";
import { TrackersService } from "./trackers.service";
import { WeakTopicsService } from "./weak-topics.service";

@Controller("api/learning")
export class LearningController {
  constructor(
    private readonly auth: AuthService,
    private readonly store: LearningStore,
    private readonly exams: ExamService,
    private readonly bank: QuestionBank,
    private readonly trackers: TrackersService,
    private readonly stars: MotivationService,
    private readonly feedback: FeedbackService,
    private readonly weak: WeakTopicsService,
  ) {}

  private async student(auth?: string) {
    return (await this.auth.auth(auth, "student")).id;
  }
  private async teacher(auth?: string) {
    return (await this.auth.auth(auth, "teacher")).id;
  }
  @Get("courses") async joined(@Headers("authorization") auth?: string) {
    return this.trackers.courses(await this.student(auth));
  }
  @Post("courses/:course/join") async enroll(
    @Param("course") course: string,
    @Headers("authorization") auth?: string,
  ) {
    const student = await this.student(auth);
    await this.store.course(course);
    await this.store.enroll(course, student);
    return { ok: true };
  }
  @Get("courses/:course/syllabus") async syllabus(
    @Param("course") course: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.exams.syllabus(await this.student(auth), course, undefined);
  }
  @Post("courses/:course/match") async match(
    @Param("course") course: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.exams.syllabus(await this.student(auth), course, body.syllabus);
  }
  @Post("readiness") async readiness(
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.exams.assess(await this.student(auth), body);
  }
  @Get("exams") async history(
    @Query("course") course: string | undefined,
    @Headers("authorization") auth?: string,
  ) {
    return this.exams.history(await this.student(auth), course);
  }
  @Post("exams") async start(
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.exams.start(await this.student(auth), body);
  }
  @Post("official/:id/start") async official(
    @Param("id") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.exams.joinOfficial(await this.student(auth), id);
  }
  @Post("courses/:course/quiz/:index") async quiz(
    @Param("course") course: string,
    @Param("index") index: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.exams.quiz(
      await this.student(auth),
      course,
      integer(/^\d+$/.test(index) ? Number(index) : NaN, 0, 11, "Topic"),
    );
  }
  @Get("attempts/:id")
  @Header("Cache-Control", "private, no-store")
  async attempt(
    @Param("id") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.exams.get(await this.student(auth), id);
  }
  @Patch("attempts/:id") async response(
    @Param("id") id: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.exams.edit(await this.student(auth), id, body, "save");
  }
  @Post("attempts/:id/submit") async submit(
    @Param("id") id: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.exams.edit(await this.student(auth), id, body, "submit");
  }
  @Post("attempts/:id/pause") async pause(
    @Param("id") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.exams.edit(await this.student(auth), id, {}, "pause");
  }
  @Post("attempts/:id/resume") async resume(
    @Param("id") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.exams.edit(await this.student(auth), id, {}, "resume");
  }
  @Get("courses/:course/mistakes") async mistakes(
    @Param("course") course: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.exams.mistakes(await this.student(auth), course);
  }
  @Post("courses/:course/mistakes/revise") async revise(
    @Param("course") course: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.exams.revise(await this.student(auth), course, body);
  }
  @Get("weak") async ranked(
    @Query("course") course: string | undefined,
    @Headers("authorization") auth?: string,
  ) {
    return this.weak.rank(await this.student(auth), course);
  }
  @Get("courses/:course/weak/:index") async topic(
    @Param("course") course: string,
    @Param("index") index: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.weak.detail(
      await this.student(auth),
      course,
      integer(Number(index), 0, 11, "Topic"),
    );
  }
  @Get("courses/:course/trackers") async progress(
    @Param("course") course: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.trackers.progress(await this.student(auth), course);
  }
  @Post("meetings/:id/leave") async leave(
    @Param("id") id: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.trackers.leave(await this.student(auth), id, body);
  }
  @Get("assignments/:id/attachment") async attachment(
    @Param("id") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.trackers.file(await this.student(auth), id);
  }
  @Post("assignments/:id/submit") async assignment(
    @Param("id") id: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.trackers.submit(await this.student(auth), id, body, false);
  }
  @Post("assignments/:id/draft") async draft(
    @Param("id") id: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.trackers.submit(await this.student(auth), id, body, true);
  }
  @Get("stars") async motivation(@Headers("authorization") auth?: string) {
    return this.stars.report(await this.student(auth));
  }
  @Patch("stars/privacy") async opt(
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.stars.opt(await this.student(auth), body);
  }
  @Post("stars/freeze") async freeze(@Headers("authorization") auth?: string) {
    return this.stars.freeze(await this.student(auth));
  }
  @Get("leaderboard") async board(
    @Query("course") course = "",
    @Query("weekly") weekly = "true",
    @Headers("authorization") auth?: string,
  ) {
    return this.stars.leaderboard(
      await this.student(auth),
      course,
      weekly !== "false",
    );
  }
  @Get("notices") @Header("Cache-Control", "private, no-store") async notices(
    @Headers("authorization") auth?: string,
  ) {
    return this.stars.notices(await this.student(auth));
  }
  @Post("notices/read") async readAll(@Headers("authorization") auth?: string) {
    return this.stars.read(await this.student(auth));
  }
  @Post("notices/:id/read") async read(
    @Param("id") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.stars.read(await this.student(auth), id);
  }
  @Get("feedback") async myFeedback(@Headers("authorization") auth?: string) {
    return this.feedback.student(await this.student(auth));
  }
  @Post("feedback/:target") async review(
    @Param("target") target: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.feedback.save(await this.student(auth), target, body);
  }
  @Post("feedback/:target/skip") async skip(
    @Param("target") target: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.feedback.skip(await this.student(auth), target);
  }
  @Get("course-ratings") async courseRatings() {
    return this.feedback.courseRatings();
  }
  @Get("tutors/:id/reviews") async reviews(@Param("id") id: string) {
    return this.feedback.profile(id);
  }
  @Post("reviews/:id/helpful") async helpful(
    @Param("id") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.feedback.helpful(await this.student(auth), id);
  }
  @Post("reviews/:id/report") async report(
    @Param("id") id: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.feedback.report(
      (await this.auth.auth(auth)).id,
      id,
      body.reason,
    );
  }

  @Get("teacher/:course/trackers") async classView(
    @Param("course") course: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.trackers.classView(await this.teacher(auth), course);
  }
  @Patch("teacher/:course/policy") async policy(
    @Param("course") course: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.trackers.policy(await this.teacher(auth), course, body);
  }
  @Get("teacher/:course/questions") async questions(
    @Param("course") course: string,
    @Headers("authorization") auth?: string,
  ) {
    await this.store.owned(course, await this.teacher(auth));
    return this.store.db.manager.findBy(LearningQuestion, { course });
  }
  @Post("teacher/:course/questions") async question(
    @Param("course") course: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.bank.save(await this.teacher(auth), course, body);
  }
  @Patch("teacher/:course/questions/:id") async changeQuestion(
    @Param("course") course: string,
    @Param("id") id: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.bank.save(await this.teacher(auth), course, body, id);
  }
  @Post("teacher/:course/questions/:id/approval") async approval(
    @Param("course") course: string,
    @Param("id") id: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.bank.moderate(
      await this.teacher(auth),
      course,
      id,
      body.approved === true,
    );
  }
  @Post("teacher/:course/official") async publishExam(
    @Param("course") course: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.exams.publish(await this.teacher(auth), course, body);
  }
  @Post("teacher/:course/meetings") async meeting(
    @Param("course") course: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.trackers.attendanceSession(
      await this.teacher(auth),
      course,
      body,
    );
  }
  @Post("teacher/:course/meetings/:id/mark") async mark(
    @Param("course") course: string,
    @Param("id") id: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.trackers.markAttendance(
      await this.teacher(auth),
      course,
      id,
      body,
    );
  }
  @Post("teacher/:course/meetings/:id/leave/:student") async reviewLeave(
    @Param("course") course: string,
    @Param("id") id: string,
    @Param("student") student: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.trackers.decideLeave(
      await this.teacher(auth),
      course,
      id,
      student,
      body.approve === true,
    );
  }
  @Post("teacher/:course/assignments") async createAssignment(
    @Param("course") course: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.trackers.assignment(await this.teacher(auth), course, body);
  }
  @Patch("teacher/:course/submissions/:id") async grade(
    @Param("course") course: string,
    @Param("id") id: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.trackers.grade(await this.teacher(auth), course, id, body);
  }
  @Get("teacher/:course/submissions/:id/attachment") async submittedFile(
    @Param("course") course: string,
    @Param("id") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.trackers.submissionFile(await this.teacher(auth), course, id);
  }
  @Get("teacher/:course/audit") async audit(
    @Param("course") course: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.trackers.audit(await this.teacher(auth), course);
  }
  @Post("teacher/:course/message") async message(
    @Param("course") course: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.trackers.message(await this.teacher(auth), course, body);
  }
  @Get("teacher/:course/stars") async classMotivation(
    @Param("course") course: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.stars.classStars(await this.teacher(auth), course);
  }
  @Post("teacher/:course/challenges") async challenge(
    @Param("course") course: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.stars.challenge(await this.teacher(auth), course, body);
  }
  @Get("teacher/:course/challenges") async challenges(
    @Param("course") course: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.stars.challengeList(await this.teacher(auth), course);
  }
  @Post("teacher/:course/bonus") async bonus(
    @Param("course") course: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.stars.bonus(await this.teacher(auth), course, body);
  }
  @Get("teacher/feedback") async teacherReviews(
    @Headers("authorization") auth?: string,
  ) {
    return this.feedback.teacher(await this.teacher(auth));
  }
  @Post("teacher/reviews/:id/reply") async reply(
    @Param("id") id: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.feedback.reply(await this.teacher(auth), id, body.reply);
  }
  @Get("admin/moderation") async moderation(
    @Headers("authorization") auth?: string,
  ) {
    await this.auth.auth(auth, "admin");
    return this.feedback.moderation();
  }
  @Patch("admin/settings") async rules(
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    await this.auth.auth(auth, "admin");
    return this.stars.configure(body);
  }
  @Patch("admin/reviews/:id") async moderate(
    @Param("id") id: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    await this.auth.auth(auth, "admin");
    return this.feedback.moderate(id, body.status, body.warn === true);
  }
}
