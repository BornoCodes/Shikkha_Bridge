import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Sprout,
  TreeDeciduous,
} from "lucide-react";
import { api } from "../../shared/api";
import { ErrorLine, Metrics } from "../learning/learning-ui";
import { message } from "../learning/learning.model";
import type { Props } from "../../app/page-props";
import { ForestLandscape, TreeArt } from "./ForestArt";
import "./forest.css";

type Species = {
  id: string;
  name: string;
  seeds: number;
  unlock: number;
  locked: boolean;
  category: string;
  description: string;
  thresholds: number[];
};
type Tree = {
  id: string;
  species: string;
  plot: number;
  growth: number;
  stage: number;
  next: number | null;
  spent: number;
  plantedAt: string;
};
type Forest = {
  balance: number;
  streak: number;
  longest: number;
  daily: number;
  weekly: number;
  timezone: string;
  stages: string[];
  species: Species[];
  trees: Tree[];
  rewards: {
    key: string;
    day: string;
    reason: string;
    seeds: number;
    growth: number;
  }[];
  rules: {
    daily: { seeds: number; growth: number };
    dailyGoal: { activities: number; seeds: number; growth: number };
    weeklyGoal: { days: number; seeds: number; growth: number };
    milestones: { days: number; seeds: number }[];
  };
};
const plots = [
  [14, 67],
  [28, 50],
  [42, 74],
  [56, 52],
  [69, 68],
  [83, 48],
  [92, 72],
];

function ForestWorkspace({ token }: { token: string }) {
  const [data, setData] = useState<Forest>();
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [planted, setPlanted] = useState("");
  const pending = useRef<{ species: string; request: string } | undefined>(
    undefined,
  );
  const land = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    let live = true;
    void api<Forest>(
      "/forest?timezone=" + encodeURIComponent(zone),
      undefined,
      token,
    )
      .then((result) => {
        if (live) {
          setData(result);
          setError("");
        }
      })
      .catch((failure) => {
        if (live) setError(message(failure));
      });
    return () => {
      live = false;
    };
  }, [token, refresh]);

  const plant = async (species: Species) => {
    if (busy) return;
    const request =
      pending.current?.species === species.id
        ? pending.current.request
        : crypto.randomUUID();
    pending.current = { species: species.id, request };
    setBusy(true);
    setError("");
    setConfirmation("");
    try {
      const forest = await api<Forest>(
        "/forest/trees",
        { species: species.id, request },
        token,
      );
      pending.current = undefined;
      setData(forest);
      const tree = forest.trees.at(-1);
      if (tree) {
        setPlanted(tree.id);
        setSelected(tree.id);
        requestAnimationFrame(() =>
          document.getElementById("forest-tree-" + tree.id)?.scrollIntoView({
            block: "nearest",
            inline: "center",
            behavior: "smooth",
          }),
        );
      }
      setConfirmation(species.name + " planted.");
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  };
  if (!data)
    return (
      <section className="panel">
        <ErrorLine error={error} />
        {error ? (
          <button
            className="button outline"
            onClick={() => setRefresh(refresh + 1)}
          >
            Try again
          </button>
        ) : (
          <p>Loading your forest…</p>
        )}
      </section>
    );
  const selectedTree = data.trees.find((tree) => tree.id === selected);
  const selectedSpecies = data.species.find(
    (item) => item.id === selectedTree?.species,
  );
  const sections = Math.max(1, Math.ceil(data.trees.length / plots.length));
  return (
    <div className="page-stack forest">
      <Metrics
        items={[
          [
            "Seeds available",
            <>
              <Sprout size={20} /> {data.balance}
            </>,
          ],
          [
            "Learning streak",
            <>
              <Flame size={19} /> {data.streak} days
            </>,
          ],
          ["Longest streak", data.longest + " days"],
          [
            "Trees planted",
            <>
              <TreeDeciduous size={20} /> {data.trees.length}
            </>,
          ],
        ]}
      />
      <ErrorLine error={error} />
      <div className="forest-controls controls">
        <button
          className="button outline"
          aria-label="Explore left"
          onClick={() =>
            land.current?.scrollBy({ left: -480, behavior: "smooth" })
          }
        >
          <ChevronLeft size={18} />
        </button>
        <button
          className="button outline"
          aria-label="Explore right"
          onClick={() =>
            land.current?.scrollBy({ left: 480, behavior: "smooth" })
          }
        >
          <ChevronRight size={18} />
        </button>
        <label>
          Zoom{" "}
          <select
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
          >
            <option value={75}>75%</option>
            <option value={100}>100%</option>
            <option value={125}>125%</option>
          </select>
        </label>
      </div>
      <div
        ref={land}
        className="forest-scroll"
        tabIndex={0}
        aria-label="Your private forest landscape"
      >
        <div className="forest-land" style={{ width: `${sections * zoom}%` }}>
          {Array.from({ length: sections }, (_, index) => (
            <section
              className="forest-area"
              key={index}
              aria-label={"Forest area " + (index + 1)}
            >
              <ForestLandscape />
              {!data.trees.length && (
                <div className="forest-welcome">
                  <h2>Your forest begins here</h2>
                  <p>
                    Earn seeds by studying, then choose your first tree below.
                  </p>
                </div>
              )}
              {data.trees
                .slice(index * plots.length, (index + 1) * plots.length)
                .map((tree) => {
                  const [left, top] = plots[tree.plot % plots.length];
                  const name = data.species.find(
                    (item) => item.id === tree.species,
                  )?.name;
                  return (
                    <button
                      key={tree.id}
                      id={"forest-tree-" + tree.id}
                      className={
                        "forest-tree" +
                        (tree.id === planted ? " forest-planted" : "")
                      }
                      aria-label={name + ", " + data.stages[tree.stage]}
                      aria-pressed={tree.id === selected}
                      style={{ left: left + "%", top: top + "%", zIndex: top }}
                      onClick={() => setSelected(tree.id)}
                    >
                      <TreeArt species={tree.species} stage={tree.stage} />
                    </button>
                  );
                })}
            </section>
          ))}
        </div>
      </div>
      <p role="status">{confirmation}</p>
      {selectedTree && selectedSpecies && (
        <section className="panel forest-details">
          <TreeArt species={selectedSpecies.id} stage={selectedTree.stage} />
          <div>
            <h2>
              {selectedSpecies.name} · {data.stages[selectedTree.stage]}
            </h2>
            <p>
              {selectedTree.growth} growth points
              {selectedTree.next === null
                ? " · Fully grown"
                : " · " + selectedTree.next + " needed for the next stage"}
            </p>
            <p>
              Planted {new Date(selectedTree.plantedAt).toLocaleDateString()}
            </p>
          </div>
        </section>
      )}
      <section className="panel page-stack">
        <h2>Choose a tree</h2>
        <div className="forest-species">
          {data.species.map((item) => (
            <article key={item.id} className="forest-specimen">
              <TreeArt species={item.id} stage={6} />
              <h3>{item.name}</h3>
              <p>{item.description}</p>
              <small>
                {item.category} · {item.seeds} seeds
              </small>
              <button
                className="button outline"
                disabled={busy || item.locked || data.balance < item.seeds}
                onClick={() => void plant(item)}
              >
                {item.locked
                  ? item.unlock + "-day streak needed"
                  : data.balance < item.seeds
                    ? "Need more seeds"
                    : "Plant " + item.name}
              </button>
            </article>
          ))}
        </div>
      </section>
      <div className="forest-goals">
        <section className="panel page-stack">
          <h2>Learning goals</h2>
          <p>
            Earn {data.rules.daily.seeds} seed and {data.rules.daily.growth}{" "}
            growth point on each active day. All planted trees receive the same
            newly earned growth points.
          </p>
          <label>
            Daily goal · {Math.min(data.daily, data.rules.dailyGoal.activities)}{" "}
            of {data.rules.dailyGoal.activities} activities
            <progress
              value={data.daily}
              max={data.rules.dailyGoal.activities}
            />
          </label>
          <label>
            Weekly goal · {data.weekly} active days
            <progress value={data.weekly} max={data.rules.weeklyGoal.days} />
          </label>
          <p>
            Streak milestones:{" "}
            {data.rules.milestones
              .map((item) => item.days + " days (+" + item.seeds + " seeds)")
              .join(", ")}
            .
          </p>
          <small>Calendar uses {data.timezone}.</small>
        </section>
        <section className="panel page-stack">
          <h2>Seed history</h2>
          {data.rewards.length === 0 && (
            <p>Complete a learning activity to earn your first seeds.</p>
          )}
          <ul className="learn-list forest-history">
            {[
              ...data.rewards.map((row) => ({
                key: row.key,
                day: row.day,
                reason: row.reason,
                seeds: row.seeds,
              })),
              ...data.trees.map((tree) => ({
                key: tree.id,
                day: tree.plantedAt.slice(0, 10),
                reason:
                  "Planted " +
                  data.species.find((item) => item.id === tree.species)?.name,
                seeds: -tree.spent,
              })),
            ]
              .sort((a, b) => b.day.localeCompare(a.day))
              .slice(0, 30)
              .map((row) => (
                <li key={row.key}>
                  {row.day} · {row.reason} ·{" "}
                  <b>
                    {row.seeds > 0 ? "+" : ""}
                    {row.seeds} seeds
                  </b>
                </li>
              ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

export function StudyForest({ session }: Props) {
  return session?.role === "student" ? (
    <ForestWorkspace token={session.token} key={session.token} />
  ) : (
    <section className="panel">
      <h2>Sign in to grow your forest</h2>
      <p>Your forest is saved to your student account.</p>
    </section>
  );
}
