import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Award, Flame, Star, TrendingDown, TrendingUp } from "lucide-react";
import { api } from "../../shared/api";
import type { Props } from "../../app/page-props";
import type { TeacherMotivationData } from "./motivation.model";

export function TeacherMotivation({ session, notice }: Props) {
  const [data, setData] = useState<TeacherMotivationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [bonusStudent, setBonusStudent] = useState("");
  const [bonusAmount, setBonusAmount] = useState(5);
  const [bonusReason, setBonusReason] = useState("");
  const [chalTitle, setChalTitle] = useState("");
  const [chalDesc, setChalDesc] = useState("");
  const [chalStars, setChalStars] = useState(20);
  const [chalDue, setChalDue] = useState(
    new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
  );

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      const res = await api<TeacherMotivationData>(
        "/motivation/teacher",
        undefined,
        session.token,
      );
      setData(res);
      if (!bonusStudent && res.students.length) {
        setBonusStudent(res.students[0].studentId);
      }
    } catch (e) {
      notice(
        e instanceof Error ? e.message : "Could not load class motivation.",
      );
    } finally {
      setLoading(false);
    }
  }, [session, notice, bonusStudent]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!session || (session.role !== "teacher" && session.role !== "admin")) {
    return <div className="panel">A teacher account is required.</div>;
  }

  const awardBonus = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api(
        "/motivation/teacher/bonus",
        { studentId: bonusStudent, amount: bonusAmount, reason: bonusReason },
        session.token,
      );
      setBonusReason("");
      notice(`Awarded +${bonusAmount} bonus stars!`);
      await load();
    } catch (err) {
      notice(err instanceof Error ? err.message : "Could not award bonus.");
    }
  };

  const createChallenge = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api(
        "/motivation/teacher/challenges",
        {
          title: chalTitle,
          description: chalDesc,
          rewardStars: chalStars,
          dueDate: chalDue,
        },
        session.token,
      );
      setChalTitle("");
      setChalDesc("");
      notice("Class challenge published!");
      await load();
    } catch (err) {
      notice(err instanceof Error ? err.message : "Could not create challenge.");
    }
  };

  const awardChallenge = async (challengeId: string, studentId: string) => {
    try {
      await api(
        `/motivation/teacher/challenges/${challengeId}/award`,
        { studentId },
        session.token,
      );
      notice("Challenge stars awarded!");
      await load();
    } catch (err) {
      notice(err instanceof Error ? err.message : "Could not award challenge.");
    }
  };

  if (loading && !data) {
    return <div className="panel">Loading class motivation…</div>;
  }

  return (
    <div className="page-stack">
      <section className="panel page-stack">
        <div className="panel-heading">
          <h2>
            <Star size={18} className="inline" /> Class Motivation Overview
          </h2>
          <span className="week-pill">
            Daily teacher bonus cap: {data?.teacherDailyBonusCap ?? 25} ★
          </span>
        </div>
        <div className="page-grid">
          <div className="panel">
            <p>Class Total Stars</p>
            <h3>★ {data?.classTotalStars ?? 0}</h3>
          </div>
          <div className="panel">
            <p>Avg Stars / Student (This Week)</p>
            <h3>{data?.avgWeeklyStars ?? 0} ★</h3>
          </div>
          <div className="panel">
            <p>Active Students</p>
            <h3>{data?.studentCount ?? 0}</h3>
          </div>
          <div className="panel">
            <p>Needs Encouragement</p>
            <h3>{data?.fallingActivity.length ?? 0}</h3>
          </div>
        </div>
      </section>

      <div className="page-grid">
        <section className="panel form-stack">
          <h3>
            <Award size={16} className="inline" /> Award Bonus Stars
          </h3>
          <form className="form-stack" onSubmit={(e) => void awardBonus(e)}>
            <label>
              Student
              <select
                value={bonusStudent}
                onChange={(e) => setBonusStudent(e.target.value)}
                required
              >
                {data?.students.map((s) => (
                  <option key={s.studentId} value={s.studentId}>
                    {s.name} (★ {s.totalStars})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Bonus Stars (1–20)
              <input
                type="number"
                min={1}
                max={20}
                value={bonusAmount}
                onChange={(e) => setBonusAmount(Number(e.target.value))}
                required
              />
            </label>
            <label>
              Reason
              <input
                value={bonusReason}
                onChange={(e) => setBonusReason(e.target.value)}
                placeholder="Great class participation"
                required
              />
            </label>
            <button className="button primary">Award Bonus Stars</button>
          </form>
        </section>

        <section className="panel form-stack">
          <h3>Create Class Challenge</h3>
          <form className="form-stack" onSubmit={(e) => void createChallenge(e)}>
            <label>
              Challenge Title
              <input
                value={chalTitle}
                onChange={(e) => setChalTitle(e.target.value)}
                placeholder="Complete Unit 3 by Friday"
                required
              />
            </label>
            <label>
              Description
              <input
                value={chalDesc}
                onChange={(e) => setChalDesc(e.target.value)}
                placeholder="Pass all segment quizzes and submit the worksheet"
              />
            </label>
            <div className="segment-time-grid">
              <label>
                Reward Stars
                <input
                  type="number"
                  min={5}
                  max={50}
                  value={chalStars}
                  onChange={(e) => setChalStars(Number(e.target.value))}
                />
              </label>
              <label>
                Due Date
                <input
                  type="date"
                  value={chalDue}
                  onChange={(e) => setChalDue(e.target.value)}
                />
              </label>
            </div>
            <button className="button primary">Publish Challenge</button>
          </form>
        </section>
      </div>

      <div className="page-grid">
        <section className="panel page-stack">
          <h3>
            <TrendingUp size={16} className="inline" /> Most Improved Students
          </h3>
          {data?.mostImproved.map((s) => (
            <div className="event" key={s.studentId}>
              <span>{s.name}</span>
              <span className="week-pill">
                {s.thisWeekStars} ★ this week ({s.deltaStars >= 0 ? "+" : ""}
                {s.deltaStars})
              </span>
            </div>
          ))}
        </section>

        <section className="panel page-stack">
          <h3>
            <TrendingDown size={16} className="inline" /> Falling / Low Activity
          </h3>
          {data?.fallingActivity.length ? (
            data.fallingActivity.map((s) => (
              <div className="event" key={s.studentId}>
                <span>
                  {s.name} · <Flame size={13} className="inline" /> {s.streak}d
                  streak
                </span>
                <span className="week-pill">{s.thisWeekStars} ★ this week</span>
              </div>
            ))
          ) : (
            <p>All students are staying active this week!</p>
          )}
        </section>
      </div>

      <section className="panel page-stack">
        <h3>Active Class Challenges</h3>
        {data?.challenges.map((c) => (
          <article className="panel form-stack" key={c.id}>
            <div className="panel-heading">
              <strong>{c.title}</strong>
              <span className="week-pill">
                +{c.rewardStars} ★ · Due {c.dueDate}
              </span>
            </div>
            {c.description && <p>{c.description}</p>}
            <div className="controls">
              {data.students.map((s) => {
                const done = c.completedStudentIds.includes(s.studentId);
                return (
                  <button
                    key={s.studentId}
                    type="button"
                    className={done ? "button outline" : "button primary"}
                    disabled={done}
                    onClick={() => void awardChallenge(c.id, s.studentId)}
                  >
                    {done ? `✓ ${s.name}` : `Mark ${s.name} Done`}
                  </button>
                );
              })}
            </div>
          </article>
        ))}
        {!data?.challenges.length && <p>No class challenges created yet.</p>}
      </section>
    </div>
  );
}

