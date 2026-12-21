import {
  BadRequestException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { readFile } from "node:fs/promises";

export async function studyRequest(
  action: string,
  prompt: object,
): Promise<any> {
  const origin = process.env.AI_URL;
  if (!origin)
    throw new ServiceUnavailableException("The study service is unavailable.");
  let response: Response;
  try {
    response = await fetch(new URL("/" + action, origin), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(prompt),
      signal: AbortSignal.timeout(110000),
    });
  } catch {
    throw new ServiceUnavailableException(
      "The study service timed out or could not be reached.",
    );
  }
  if ([400, 413, 422].includes(response.status)) {
    const error = await response.json().catch(() => ({}));
    throw new BadRequestException(
      typeof error.detail === "string"
        ? error.detail
        : "Check the study material.",
    );
  }
  if (action === "flashcards" && [502, 503].includes(response.status)) {
    const error = await response.json().catch(() => ({}));
    if (typeof error.detail === "string")
      throw new ServiceUnavailableException(error.detail);
  }
  if (action === "transcribe" && response.status === 503) {
    const error = await response.json().catch(() => ({}));
    if (typeof error.detail === "string")
      throw new ServiceUnavailableException(error.detail);
  }
  if (!response.ok)
    throw new ServiceUnavailableException(
      "The study service could not generate a result.",
    );
  return response.json();
}

export async function transcribeUploadedFile(
  filePath: string,
  filename: string,
  start?: number,
  end?: number,
): Promise<{ text: string }> {
  const origin = process.env.AI_URL;
  if (!origin)
    throw new ServiceUnavailableException("The study service is unavailable.");
  const raw = await readFile(filePath);
  const url = new URL("/transcribe-upload", origin);
  url.searchParams.set("filename", filename);
  if (typeof start === "number" && start >= 0) {
    url.searchParams.set("start", String(Math.floor(start)));
  }
  if (typeof end === "number" && end > 0) {
    url.searchParams.set("end", String(Math.floor(end)));
  }
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: raw,
      signal: AbortSignal.timeout(115000),
    });
  } catch {
    throw new ServiceUnavailableException(
      "Video transcription timed out or the AI service could not be reached.",
    );
  }
  if ([400, 413, 422, 503].includes(response.status)) {
    const error = await response.json().catch(() => ({}));
    const message =
      typeof error.detail === "string"
        ? error.detail
        : "Could not transcribe the uploaded video.";
    if (response.status === 503) throw new ServiceUnavailableException(message);
    throw new BadRequestException(message);
  }
  if (!response.ok) {
    throw new ServiceUnavailableException(
      "Automatic video transcription failed.",
    );
  }
  return (await response.json()) as { text: string };
}
