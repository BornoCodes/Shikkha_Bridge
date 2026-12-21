import { useState } from "react";
import type { Props } from "../../app/page-props";
import { Feedback as LegacyFeedback } from "../tutoring/Feedback";
import { dateLabel, learn } from "./learning.model";
import {
  ErrorLine,
  Metrics,
  useLearningActions,
  useLearningData,
} from "./learning-ui";

const categories = {
  clarity: "Clarity",
  knowledge: "Subject knowledge",
  pace: "Pace",
  engagement: "Engagement",
  punctuality: "Punctuality",
  materials: "Usefulness of materials",
};
const tags = [
  "Easy to follow",
  "Great examples",
  "Too fast",
  "Too slow",
  "Needed more practice problems",
  "Very helpful",
  "Well prepared",
];
type Review = {
  id: string;
  target: string;
  title: string;
  teacher: string;
  rating: number;
  categories: Record<string, number>;
  tags: string[];
  comment: string;
  improvement: string;
  status: string;
  anonymous: boolean;
  reply: string | null;
  createdAt: string;
  editable?: boolean;
  author?: string;
  helpful?: number;
  student?: string;
  reports?: string[];
};
type Target = {
  target: string;
  course: string;
  teacher: string;
  title: string;
};
type Summary = {
  count: number;
  average: number | null;
  minimum?: number;
  categories: Record<string, number | null>;
  tags: Array<{ label: string; count: number }>;
  reviews: Review[];
};
type Rules = {
  stars: Record<string, number>;
  levels: number[];
  badges: Record<string, number> | null;
  feedbackDays: number;
  editHours: number;
  minimumReviews: number;
  words: string[];
  dailyCap: number;
  lowRating: number;
  leaderboard: boolean;
};

function RateForm({
  title,
  item,
  busy,
  save,
  cancel,
}: {
  title: string;
  item?: Review;
  busy: boolean;
  save: (body: object) => void;
  cancel: () => void;
}) {
  const [rating, setRating] = useState(item?.rating ?? 5);
  return (
    <section className="panel page-stack">
      <h2>Rate {title}</h2>
      <form
        className="learn-form"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          save({
            rating,
            categories: Object.fromEntries(
              Object.keys(categories).map((key) => [
                key,
                Number(form.get(key)),
              ]),
            ),
            tags: form.getAll("tags"),
            comment: form.get("comment"),
            improvement: form.get("improvement"),
            anonymous: form.has("anonymous"),
          });
        }}
      >
        <label>
          Overall rating
          <select
            value={rating}
            onChange={(event) => setRating(Number(event.currentTarget.value))}
          >
            {[5, 4, 3, 2, 1].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        {Object.entries(categories).map(([key, label]) => (
          <label key={key}>
            {label}
            <select name={key} defaultValue={item?.categories[key] ?? 5}>
              {[5, 4, 3, 2, 1].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
        ))}
        <fieldset className="learn-wide">
          <legend>Quick tags</legend>
          <div className="learn-checks">
            {tags.map((value) => (
              <label key={value}>
                <input
                  type="checkbox"
                  name="tags"
                  value={value}
                  defaultChecked={item?.tags.includes(value)}
                />
                {value}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="learn-wide">
          Comment (optional)
          <textarea
            name="comment"
            maxLength={1200}
            defaultValue={item?.comment}
          />
        </label>
        {rating <= 2 && (
          <label className="learn-wide">
            What went wrong?
            <textarea
              name="improvement"
              required
              maxLength={600}
              defaultValue={item?.improvement}
            />
          </label>
        )}
        <label className="learn-checks">
          <input
            type="checkbox"
            name="anonymous"
            defaultChecked={item?.anonymous ?? true}
          />
          Publish anonymously
        </label>
        <div className="controls">
          <button className="button primary" disabled={busy}>
            Submit feedback
          </button>
          <button type="button" className="button outline" onClick={cancel}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}

function ReviewText({ item }: { item: Review }) {
  return (
    <>
      <h3>{item.title}</h3>
      <p>
        {item.rating}/5 · {item.author ?? item.status} ·{" "}
        {dateLabel(item.createdAt)}
      </p>
      {!!item.tags.length && <p>{item.tags.join(" · ")}</p>}
      {item.comment && <p>{item.comment}</p>}
      {item.improvement && <p>What went wrong: {item.improvement}</p>}
      {item.reply && <p>Tutor reply: {item.reply}</p>}
    </>
  );
}

export function StudentFeedback(props: Props) {
  if (!props.session) return <LegacyFeedback {...props} />;
  return (
    <PersonalReviews token={props.session.token} navigate={props.navigate} />
  );
}
function PersonalReviews({
  token,
  navigate,
}: {
  token: string;
  navigate: Props["navigate"];
}) {
  const [target, setTarget] = useState(""),
    [saved, setSaved] = useState(false);
  const actions = useLearningActions(token);
  const result = useLearningData<{ eligible: Target[]; reviews: Review[] }>(
    token,
    "/feedback",
    actions.version,
  );
  const edited = result.data?.reviews.find((item) => item.target === target);
  const title =
    edited?.title ??
    result.data?.eligible.find((item) => item.target === target)?.title ??
    "your tutor";
  return (
    <div className="page-stack learn-page">
      <section className="panel page-stack">
        <h2>Rate Your Tutor</h2>
        <ErrorLine error={actions.error || result.error} />
        {saved && <p role="status">Thank you for your feedback.</p>}
        {result.data?.eligible.length === 0 && (
          <p>
            You can rate eligible lectures after recorded attendance or a passed
            segment quiz.
          </p>
        )}
        <ul className="learn-list">
          {result.data?.eligible.map((item) => (
            <li key={item.target}>
              <b>{item.title}</b>
              <div className="controls">
                <button
                  className="button primary"
                  onClick={() => setTarget(item.target)}
                >
                  Rate Your Tutor
                </button>
                <button
                  className="button outline"
                  onClick={() =>
                    void actions.send(
                      "/feedback/" + encodeURIComponent(item.target) + "/skip",
                    )
                  }
                >
                  Skip
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
      {target && (
        <RateForm
          key={target}
          title={title}
          item={edited}
          busy={actions.busy}
          cancel={() => setTarget("")}
          save={(body) =>
            void actions.run(async () => {
              await learn(
                token,
                "/feedback/" + encodeURIComponent(target),
                body,
              );
              setTarget("");
              setSaved(true);
            })
          }
        />
      )}
      <section className="panel page-stack">
        <h2>My Feedback</h2>
        <ul className="learn-list">
          {result.data?.reviews.map((item) => (
            <li key={item.id}>
              <ReviewText item={item} />
              <div className="controls">
                {item.editable && (
                  <button
                    className="button outline"
                    onClick={() => setTarget(item.target)}
                  >
                    Edit feedback
                  </button>
                )}
                <button
                  className="button outline"
                  onClick={() => navigate("tutor-reviews", item.teacher)}
                >
                  View tutor reviews
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function RatingSummary({ data }: { data: Summary }) {
  return (
    <>
      <Metrics
        items={[
          [
            "Average rating",
            data.average === null ? "—" : data.average + " / 5",
          ],
          ["Reviews", data.count],
        ]}
      />
      <div className="learn-form">
        {Object.entries(data.categories).map(([key, value]) => (
          <label key={key}>
            {categories[key as keyof typeof categories] ?? key} {value ?? "—"}
            <progress max={5} value={value ?? 0} />
          </label>
        ))}
      </div>
      {!!data.tags.length && (
        <p>
          {data.tags
            .map((item) => item.label + " (" + item.count + ")")
            .join(" · ")}
        </p>
      )}
    </>
  );
}

export function TutorProfileReviews({ lessonId, session, navigate }: Props) {
  const token = session?.token;
  const result = useLearningData<Summary>(
    token,
    "/tutors/" + lessonId + "/reviews",
  );
  const [sort, setSort] = useState("latest"),
    [report, setReport] = useState(""),
    [helpful, setHelpful] = useState<string[]>([]);
  const actions = useLearningActions(token ?? "");
  const data = result.data;
  return (
    <section className="panel page-stack">
      <h2>Tutor ratings and reviews</h2>
      <button className="text-link" onClick={() => navigate("consultation")}>
        Back to tutors
      </button>
      <ErrorLine error={result.error || actions.error} />
      {data && (
        <>
          <RatingSummary data={data} />
          {data.average === null && (
            <p>Public ratings appear after {data.minimum} published reviews.</p>
          )}
          <label>
            Sort reviews
            <select
              value={sort}
              onChange={(event) => setSort(event.currentTarget.value)}
            >
              <option value="latest">Most recent</option>
              <option value="helpful">Most helpful</option>
            </select>
          </label>
          <ul className="learn-list">
            {data.reviews
              .slice()
              .sort((a, b) =>
                sort === "helpful" ? (b.helpful ?? 0) - (a.helpful ?? 0) : 0,
              )
              .map((item) => (
                <li key={item.id}>
                  <ReviewText item={item} />
                  {token && (
                    <div className="controls">
                      <button
                        className="button outline"
                        disabled={actions.busy || helpful.includes(item.id)}
                        onClick={() =>
                          void actions.run(async () => {
                            await learn(
                              token,
                              "/reviews/" + item.id + "/helpful",
                              {},
                            );
                            setHelpful((items) => [...items, item.id]);
                          })
                        }
                      >
                        Helpful ·{" "}
                        {(item.helpful ?? 0) +
                          Number(helpful.includes(item.id))}
                      </button>
                      <button
                        className="button outline"
                        onClick={() => setReport(item.id)}
                      >
                        Report review
                      </button>
                    </div>
                  )}
                  {report === item.id && (
                    <form
                      className="learn-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const reason = new FormData(event.currentTarget).get(
                          "reason",
                        );
                        void actions.run(async () => {
                          await learn(
                            token,
                            "/reviews/" + item.id + "/report",
                            { reason },
                          );
                          setReport("");
                        });
                      }}
                    >
                      <label>
                        Report reason
                        <input name="reason" required maxLength={800} />
                      </label>
                      <button
                        className="button primary"
                        disabled={actions.busy}
                      >
                        Submit report
                      </button>
                    </form>
                  )}
                </li>
              ))}
          </ul>
        </>
      )}
    </section>
  );
}

export function TeacherFeedback({ session }: Props) {
  if (!session) return null;
  return <TeacherReviews token={session.token} />;
}
function TeacherReviews({ token }: { token: string }) {
  const actions = useLearningActions(token),
    result = useLearningData<Summary>(
      token,
      "/teacher/feedback",
      actions.version,
    );
  const [filter, setFilter] = useState(""),
    [reply, setReply] = useState(""),
    [report, setReport] = useState("");
  return (
    <section className="panel page-stack">
      <h2>My Feedback</h2>
      <ErrorLine error={result.error || actions.error} />
      {result.data && (
        <>
          <RatingSummary data={result.data} />
          <div className="learn-trend" aria-label="Rating trend">
            {result.data.reviews
              .slice(0, 15)
              .reverse()
              .map((item) => (
                <div
                  key={item.id}
                  title={item.title + " · " + item.rating + "/5"}
                >
                  <span style={{ height: item.rating * 20 + "%" }} />
                </div>
              ))}
          </div>
          <label>
            Filter by lecture
            <input
              value={filter}
              onChange={(event) => setFilter(event.currentTarget.value)}
            />
          </label>
          <ul className="learn-list">
            {result.data.reviews
              .filter((item) =>
                item.title.toLowerCase().includes(filter.toLowerCase()),
              )
              .map((item) => (
                <li key={item.id}>
                  <ReviewText item={item} />
                  <div className="controls">
                    <button
                      className="button outline"
                      onClick={() => {
                        setReply(item.id);
                        setReport("");
                      }}
                    >
                      Reply publicly
                    </button>
                    <button
                      className="button outline"
                      onClick={() => {
                        setReport(item.id);
                        setReply("");
                      }}
                    >
                      Report review
                    </button>
                  </div>
                  {(reply === item.id || report === item.id) && (
                    <form
                      className="learn-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const text = new FormData(event.currentTarget).get(
                          "text",
                        );
                        void actions.run(async () => {
                          await learn(
                            token,
                            reply
                              ? "/teacher/reviews/" + item.id + "/reply"
                              : "/reviews/" + item.id + "/report",
                            reply ? { reply: text } : { reason: text },
                          );
                          setReply("");
                          setReport("");
                        });
                      }}
                    >
                      <label>
                        {reply ? "Public reply" : "Reason"}
                        <textarea
                          name="text"
                          required
                          maxLength={reply ? 600 : 800}
                        />
                      </label>
                      <button
                        className="button primary"
                        disabled={actions.busy}
                      >
                        {reply ? "Post reply" : "Submit report"}
                      </button>
                    </form>
                  )}
                </li>
              ))}
          </ul>
        </>
      )}
    </section>
  );
}

export function ReviewModeration({ session }: Props) {
  if (!session) return null;
  return <Moderation token={session.token} />;
}
function Moderation({ token }: { token: string }) {
  const actions = useLearningActions(token);
  const data = useLearningData<{
    rules: Rules;
    stats: { count: number; average: number | null; enrollments: number };
    teachers: Array<{
      teacher: string;
      name: string;
      count: number;
      average: number | null;
      needsAttention: boolean;
    }>;
    items: Review[];
  }>(token, "/admin/moderation", actions.version);
  const result = data.data;
  if (!result)
    return (
      <section className="panel">
        <ErrorLine error={data.error} />
        {!data.error && "Loading moderation…"}
      </section>
    );
  return (
    <div className="page-stack learn-page">
      <section className="panel page-stack">
        <h2>Feedback Moderation</h2>
        <ErrorLine error={actions.error} />
        <Metrics
          items={[
            ["Published reviews", result.stats.count],
            ["Average rating", result.stats.average ?? "—"],
            ["Course enrollments", result.stats.enrollments],
          ]}
        />
        <ul className="learn-list">
          {result.teachers.map((row) => (
            <li key={row.teacher}>
              {row.name} · {row.average ?? "—"} / 5 · {row.count} reviews{" "}
              {row.needsAttention && "· Needs attention"}
            </li>
          ))}
        </ul>
        {result.items.length === 0 && <p>No pending or reported reviews.</p>}
        <ul className="learn-list">
          {result.items.map((item) => (
            <li key={item.id}>
              <ReviewText item={item} />
              <p>
                Student account {item.student} · Tutor account {item.teacher}
              </p>
              {item.reports?.map((report, index) => (
                <p key={index}>Report: {report}</p>
              ))}
              <form
                className="learn-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  void actions.send(
                    "/admin/reviews/" + item.id,
                    { status: form.get("status"), warn: form.has("warn") },
                    "PATCH",
                  );
                }}
              >
                <label>
                  Moderation action
                  <select name="status">
                    <option value="published">Approve or keep published</option>
                    <option value="hidden">Hide</option>
                    <option value="removed">Remove</option>
                  </select>
                </label>
                <label className="learn-checks">
                  <input name="warn" type="checkbox" /> Send a warning to the
                  student
                </label>
                <button className="button primary" disabled={actions.busy}>
                  Apply moderation
                </button>
              </form>
            </li>
          ))}
        </ul>
      </section>
      <section className="panel page-stack">
        <h2>Learning and feedback rules</h2>
        <form
          className="learn-form"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const stars = Object.fromEntries(
              Object.keys(result.rules.stars).map((key) => [
                key,
                Number(form.get("stars-" + key)),
              ]),
            );
            void actions.send(
              "/admin/settings",
              {
                stars,
                badges: Object.fromEntries(
                  ["quiz", "mistake", "streak", "attendance"].map((key) => [
                    key,
                    Number(form.get("badge-" + key)),
                  ]),
                ),
                levels: String(form.get("levels")).split(",").map(Number),
                words: String(form.get("words"))
                  .split("\n")
                  .map((word) => word.trim())
                  .filter(Boolean),
                feedbackDays: Number(form.get("feedbackDays")),
                editHours: Number(form.get("editHours")),
                minimumReviews: Number(form.get("minimumReviews")),
                dailyCap: Number(form.get("dailyCap")),
                lowRating: Number(form.get("lowRating")),
                leaderboard: form.has("leaderboard"),
              },
              "PATCH",
            );
          }}
        >
          {Object.entries(result.rules.stars).map(([key, value]) => (
            <label key={key}>
              Stars · {key}
              <input
                name={"stars-" + key}
                type="number"
                min={0}
                max={100}
                required
                defaultValue={value}
              />
            </label>
          ))}
          {Object.entries({
            quiz: 1,
            mistake: 10,
            streak: 7,
            attendance: 10,
          }).map(([key, value]) => (
            <label key={key}>
              Badge threshold · {key}
              <input
                name={"badge-" + key}
                type="number"
                min={1}
                max={365}
                required
                defaultValue={result.rules.badges?.[key] ?? value}
              />
            </label>
          ))}
          <label>
            Level thresholds (comma-separated)
            <input
              name="levels"
              defaultValue={result.rules.levels.join(", ")}
              required
            />
          </label>
          {(
            [
              ["feedbackDays", "Feedback window (days)", 1, 90],
              ["editHours", "Editing window (hours)", 0, 168],
              ["minimumReviews", "Minimum public reviews", 1, 50],
              ["dailyCap", "Daily star cap", 1, 1000],
              ["lowRating", "Tutor attention below rating", 1, 5],
            ] as const
          ).map(([key, label, min, max]) => (
            <label key={key}>
              {label}
              <input
                name={key}
                type="number"
                min={min}
                max={max}
                defaultValue={result.rules[key]}
                required
              />
            </label>
          ))}
          <label>
            Flagged words (one per line)
            <textarea
              name="words"
              defaultValue={result.rules.words.join("\n")}
            />
          </label>
          <label className="learn-checks">
            <input
              type="checkbox"
              name="leaderboard"
              defaultChecked={result.rules.leaderboard}
            />{" "}
            Enable opt-in leaderboard
          </label>
          <button className="button primary" disabled={actions.busy}>
            Save rules
          </button>
        </form>
      </section>
    </div>
  );
}
