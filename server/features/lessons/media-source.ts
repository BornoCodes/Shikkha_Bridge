import { BadRequestException } from "@nestjs/common";

/** Direct media supplied by a teacher. Keep signed URLs out of public lesson responses. */
export function mediaSource(value: unknown) {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || value.length > 1000)
    throw new BadRequestException(
      "Use a direct media link of 1,000 characters or fewer.",
    );
  if (!value.trim()) return undefined;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new BadRequestException(
      "Enter a valid HTTPS link to the original audio or video file.",
    );
  }
  const allowed = new Set(
    (process.env.VIDEO_HOSTS ?? "")
      .split(",")
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  );
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    url.hash
  )
    throw new BadRequestException(
      "Use a direct HTTPS media link with no credentials or fragment.",
    );
  if (!allowed.has(url.hostname))
    throw new BadRequestException(
      "This media host is not approved. Ask an administrator to add its hostname to VIDEO_HOSTS.",
    );
  return url.href;
}
