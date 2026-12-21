import { BadRequestException } from "@nestjs/common";

export const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export function dayKey(value: unknown) {
  if (typeof value !== "string" || !/^20\d\d-\d\d-\d\d$/.test(value))
    throw new BadRequestException("Choose a valid calendar date.");
  const parsed = new Date(value + "T00:00:00Z");
  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  )
    throw new BadRequestException("Choose a valid calendar date.");
  return value;
}

export function clock(value: unknown) {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value))
    throw new BadRequestException("Choose a valid time.");
  return value;
}

export function timeZone(value: unknown) {
  if (typeof value === "string" && value.length <= 80) {
    try {
      return Intl.DateTimeFormat("en", { timeZone: value }).resolvedOptions()
        .timeZone;
    } catch {
      // Invalid IANA zone.
    }
  }
  throw new BadRequestException("Choose a valid time zone.");
}

export function addDays(day: string, count: number) {
  return new Date(Date.parse(day + "T00:00:00Z") + count * DAY)
    .toISOString()
    .slice(0, 10);
}

export function weekday(day: string) {
  return (new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7;
}

function localStamp(date: Date, zone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((part) => [part.type, part.value]),
  );
  return (
    parts.year +
    "-" +
    parts.month +
    "-" +
    parts.day +
    "T" +
    parts.hour +
    ":" +
    parts.minute
  );
}

export function today(zone: string, now = new Date()) {
  return localStamp(now, zone).slice(0, 10);
}

export function wallTime(date: string, time: string, zone: string) {
  const requested = date + "T" + time;
  const target = Date.parse(requested + "Z");
  let guess = target;
  for (let attempt = 0; attempt < 4; attempt++) {
    const actual = localStamp(new Date(guess), zone);
    if (actual === requested) return new Date(guess);
    guess += target - Date.parse(actual + "Z");
  }
  throw new BadRequestException(
    "This local time does not exist because the clocks change. Choose another time.",
  );
}

export function reminderTime(date: string, time: string, zone: string) {
  // A reminder can move forward when the same local minute is skipped by DST.
  const target = Date.parse(date + "T" + time + "Z");
  for (let minutes = 0; minutes <= 180; minutes += 15) {
    const candidate = new Date(target + minutes * MINUTE).toISOString();
    try {
      return wallTime(candidate.slice(0, 10), candidate.slice(11, 16), zone);
    } catch (error) {
      if (!(error instanceof BadRequestException)) throw error;
    }
  }
  return wallTime(date, "12:00", zone);
}
