import { useEffect, useState, type ReactNode } from "react";
import { learn, message, readinessLabel, type Topic } from "./learning.model";
import "./learning.css";

export function useLearningData<T>(
  token: string | undefined,
  path: string,
  version = 0,
  interval = 0,
) {
  const [loaded, setLoaded] = useState<{
    key: string;
    data?: T;
    error?: string;
  }>();
  const key = token + " " + path;
  useEffect(() => {
    if (!path) return;
    let live = true,
      running = false;
    async function reload() {
      if (running) return;
      running = true;
      try {
        const data = await learn<T>(token, path);
        if (live) setLoaded({ key, data });
      } catch (error) {
        if (live)
          setLoaded((current) => ({
            key,
            data: current?.key === key ? current.data : undefined,
            error: message(error),
          }));
      } finally {
        running = false;
      }
    }
    void reload();
    const timer = interval ? window.setInterval(reload, interval) : undefined;
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [token, path, key, version, interval]);
  return loaded?.key === key ? loaded : { data: undefined, error: undefined };
}

export function useLearningActions(token: string) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [version, setVersion] = useState(0);
  async function run<T>(work: () => Promise<T>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await work();
      setVersion((value) => value + 1);
      return result;
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }
  const send = <T,>(path: string, body: unknown = {}, method?: string) =>
    run(() => learn<T>(token, path, body, method));
  return { busy, error, version, run, send };
}

export function ErrorLine({ error }: { error?: string }) {
  return error ? (
    <p className="learn-error" role="alert">
      {error}
    </p>
  ) : null;
}
export function Metrics({ items }: { items: Array<[string, ReactNode]> }) {
  return (
    <dl className="learn-metrics">
      {items.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export function TopicTable({ topics }: { topics: Topic[] }) {
  return (
    <ul className="learn-list">
      {topics.map((topic) => (
        <li key={topic.index}>
          <b>{topic.title}</b> · {readinessLabel(topic.score)}{" "}
          {topic.score !== null && `· ${topic.score}%`}
          {topic.score !== null && (
            <progress
              value={topic.score}
              max={100}
              aria-label={topic.title + " readiness"}
            />
          )}
          <p>
            {topic.confidence} · {topic.attempts} graded attempts ·{" "}
            {topic.minutes} min suggested
          </p>
        </li>
      ))}
    </ul>
  );
}
export function saveDownload(content: Blob, filename: string) {
  const url = URL.createObjectURL(content);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function downloadPdf(data: string, title: string) {
  saveDownload(
    new Blob([Uint8Array.from(atob(data), (char) => char.charCodeAt(0))], {
      type: "application/pdf",
    }),
    title + ".pdf",
  );
}
export async function readPdf(value: FormDataEntryValue | null) {
  if (!(value instanceof File) || !value.size) return undefined;
  if (value.size > 500000) throw new Error("Choose a PDF under 500 KB.");
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Could not read the PDF."));
    reader.readAsDataURL(value);
  });
}
