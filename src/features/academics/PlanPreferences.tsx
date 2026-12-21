import { useState } from "react";
import { goals, type Preferences, weekDays } from "./academic.model";

export function PlanPreferences({
  initial,
  subjects,
  busy,
  submit,
  close,
}: {
  initial: Preferences;
  subjects: string[];
  busy: boolean;
  submit: (preferences: Preferences) => void;
  close: () => void;
}) {
  const [options, setOptions] = useState([
    ...new Set([...subjects, ...initial.subjects]),
  ]);
  const [selected, setSelected] = useState(initial.subjects);
  const [difficult, setDifficult] = useState(initial.difficult);
  const [custom, setCustom] = useState("");
  const [days, setDays] = useState(initial.days);
  const [formError, setFormError] = useState("");

  function toggleSubject(subject: string) {
    if (selected.includes(subject)) {
      setSelected((items) => items.filter((item) => item !== subject));
      setDifficult((items) => items.filter((item) => item !== subject));
    } else if (selected.length < 16)
      setSelected((items) => [...items, subject]);
    else setFormError("Choose up to 16 subjects.");
  }

  return (
    <section className="panel page-stack">
      <h2>Study preferences</h2>
      <form
        className="academic-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!selected.length || !days.length) {
            setFormError("Choose at least one subject and one available day.");
            return;
          }
          const form = new FormData(event.currentTarget);
          setFormError("");
          submit({
            subjects: selected,
            difficult,
            days,
            goal: form.get("goal") as Preferences["goal"],
            start: String(form.get("start")),
            minutes: Number(form.get("minutes")),
            examDate: String(form.get("examDate")) || null,
            timezone: initial.timezone,
          });
        }}
      >
        <fieldset className="academic-wide">
          <legend>Subjects and difficult topics</legend>
          <div className="academic-picks">
            {options.map((subject) => (
              <div key={subject} className="academic-pick">
                <label>
                  <input
                    type="checkbox"
                    checked={selected.includes(subject)}
                    onChange={() => toggleSubject(subject)}
                  />
                  {subject}
                </label>
                {selected.includes(subject) && (
                  <label>
                    <input
                      type="checkbox"
                      checked={difficult.includes(subject)}
                      onChange={() =>
                        setDifficult((items) =>
                          items.includes(subject)
                            ? items.filter((item) => item !== subject)
                            : [...items, subject],
                        )
                      }
                    />
                    Difficult
                  </label>
                )}
              </div>
            ))}
          </div>
          <div className="controls academic-controls">
            <label>
              Other subject
              <input
                maxLength={120}
                value={custom}
                onChange={(event) => setCustom(event.currentTarget.value)}
              />
            </label>
            <button
              type="button"
              className="button outline"
              disabled={!custom.trim()}
              onClick={() => {
                const subject =
                  options.find(
                    (item) =>
                      item.toLowerCase() === custom.trim().toLowerCase(),
                  ) ?? custom.trim();
                if (!options.includes(subject))
                  setOptions((items) => [...items, subject]);
                if (!selected.includes(subject)) toggleSubject(subject);
                setCustom("");
              }}
            >
              Add subject
            </button>
          </div>
        </fieldset>
        <fieldset className="academic-wide">
          <legend>Available days</legend>
          <div className="academic-picks">
            {weekDays.map((day, index) => (
              <label key={day} className="academic-pick">
                <input
                  type="checkbox"
                  checked={days.includes(index)}
                  onChange={() =>
                    setDays((current) =>
                      current.includes(index)
                        ? current.filter((item) => item !== index)
                        : [...current, index],
                    )
                  }
                />
                {day}
              </label>
            ))}
          </div>
        </fieldset>
        <label>
          Study goal
          <select name="goal" defaultValue={initial.goal}>
            {Object.entries(goals).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Preferred start time
          <input
            type="time"
            name="start"
            required
            defaultValue={initial.start}
          />
        </label>
        <label>
          Daily study duration (minutes)
          <input
            type="number"
            name="minutes"
            min={15}
            max={240}
            required
            defaultValue={initial.minutes}
          />
        </label>
        <label>
          Exam date (optional)
          <input
            type="date"
            name="examDate"
            defaultValue={initial.examDate ?? ""}
          />
        </label>
        <p className="academic-wide academic-muted">
          Times are scheduled in {initial.timezone}.
        </p>
        {formError && (
          <p className="academic-wide academic-error" role="alert">
            {formError}
          </p>
        )}
        <div className="controls academic-wide academic-controls">
          <button className="button primary" disabled={busy}>
            Generate timetable
          </button>
          <button
            type="button"
            className="button outline"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
