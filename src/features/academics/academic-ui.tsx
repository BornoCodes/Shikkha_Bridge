import { useEffect, useState, type ReactNode } from "react";
import "./academics.css";

export function useAcademicClock() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export function useAcademicAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run<T>(action: () => Promise<T>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      return await action();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "The request failed. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export function AcademicStats({
  items,
}: {
  items: Array<[string, ReactNode]>;
}) {
  return (
    <dl className="academic-stats">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
