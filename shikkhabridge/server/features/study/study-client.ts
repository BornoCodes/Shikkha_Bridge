import {
  BadRequestException,
  ServiceUnavailableException,
} from "@nestjs/common";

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
    if (error.detail === "Connect an OpenAI API key to generate transcripts.")
      throw new ServiceUnavailableException(error.detail);
  }
  if (!response.ok)
    throw new ServiceUnavailableException(
      "The study service could not generate a result.",
    );
  return response.json();
}
