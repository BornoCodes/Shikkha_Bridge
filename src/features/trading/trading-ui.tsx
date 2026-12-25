import { useEffect, useState, type ReactNode } from "react";
import { api } from "../../shared/api";

export const taka = (value: number) => "৳" + (value / 100).toFixed(2);
export const date = (value: string) => new Date(value).toLocaleString();
export function paisa(value: FormDataEntryValue | null) {
  if (!value) return undefined;
  const decimal = String(value);
  if (!/^\d+([.]\d{1,2})?$/.test(decimal))
    throw new Error("Use an amount with up to two decimal places.");
  return Math.round(Number(decimal) * 100);
}

export const trading = <T,>(token: string, path: string, data?: unknown) =>
  api<T>("/trading" + path, data, token);

export function useTradingData<T>(
  token: string,
  path: string,
  version = 0,
  interval = 5000,
): { data?: T; error?: string } {
  const [snapshot, setSnapshot] = useState<{
    key: string;
    data?: T;
    error?: string;
  }>();
  const key = token + " " + path;
  useEffect(() => {
    let active = true,
      busy = false;
    async function refresh() {
      if (busy || !path) return;
      busy = true;
      try {
        const data = await trading<T>(token, path);
        if (active) setSnapshot({ key, data });
      } catch (error) {
        if (active)
          setSnapshot((current) => ({
            key,
            data: current?.key === key ? current.data : undefined,
            error: message(error),
          }));
      } finally {
        busy = false;
      }
    }
    void refresh();
    const timer = interval ? window.setInterval(refresh, interval) : undefined;
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [key, token, path, version, interval]);
  return snapshot?.key === key ? snapshot : {};
}

export const message = (error: unknown) =>
  error instanceof Error ? error.message : "The request failed.";
export function useTradingActions(token: string) {
  const [version, setVersion] = useState(0),
    [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  async function run<T>(work: () => Promise<T>, done = "") {
    if (busy) return;
    setBusy(true);
    setFeedback("");
    try {
      const result = await work();
      setVersion((value) => value + 1);
      setFeedback(done);
      return result;
    } catch (error) {
      setFeedback(message(error));
    } finally {
      setBusy(false);
    }
  }
  const post = <T,>(path: string, body: unknown = {}, done = "Saved.") =>
    run(() => trading<T>(token, path, body), done);
  return { version, busy, feedback, post, run };
}
export type Actions = ReturnType<typeof useTradingActions>;

export function Feedback({ text }: { text?: string }) {
  return text ? (
    <p role="status" className="trade-feedback">
      {text}
    </p>
  ) : null;
}
export function MoneyField({
  label,
  name,
  required = false,
  min = 0.01,
  defaultValue,
}: {
  label: string;
  name: string;
  required?: boolean;
  min?: number;
  defaultValue?: number;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        name={name}
        min={min}
        max="100000"
        step=".01"
        required={required}
        defaultValue={defaultValue}
      />
    </label>
  );
}
export function TradePanel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="panel trade-panel">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
export function Stats({ items }: { items: Array<[string, ReactNode]> }) {
  return (
    <dl className="trade-stats">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Status({ value }: { value: string }) {
  const names: Record<string, string> = {
    pending: "Pending Review",
    threshold: "Threshold Reached",
    bidding: "Bidding Open",
    escrow: "In Escrow",
  };
  return (
    <span className="trade-status">
      {names[value] ||
        value.replace(/^./, (character) => character.toUpperCase())}
    </span>
  );
}
export function Countdown({ ends }: { ends: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(clock);
  }, []);
  const seconds = Math.max(
    0,
    Math.ceil((new Date(ends).getTime() - now) / 1000),
  );
  if (!seconds) return <span>Ended</span>;
  const minutes = Math.floor(seconds / 60),
    hours = Math.floor(minutes / 60),
    days = Math.floor(hours / 24);
  return (
    <span>
      <time dateTime={ends}>
        {days
          ? `${days}d ${hours % 24}h`
          : hours
            ? `${hours}h ${minutes % 60}m`
            : `${minutes}m ${seconds % 60}s`}
      </time>{" "}
      left
    </span>
  );
}
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.download = filename;
  link.href = url;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function savePdf(base64: string, filename: string) {
  const bytes = Uint8Array.from(
    atob(base64.replace(/^data:[^,]+,/, "")),
    (character) => character.charCodeAt(0),
  );
  saveBlob(new Blob([bytes], { type: "application/pdf" }), filename);
}
export async function readFile(file: FormDataEntryValue | null, bytes: number) {
  if (!(file instanceof File) || !file.size) return undefined;
  if (file.size > bytes)
    throw new Error(
      `${file.name} exceeds the ${Math.floor(bytes / 1000)} KB limit.`,
    );
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read " + file.name));
    reader.readAsDataURL(file);
  });
}
