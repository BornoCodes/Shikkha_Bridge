import { BadRequestException } from "@nestjs/common";

export function str(value: unknown, max: number, required = true) {
  const result = typeof value === "string" ? value.trim() : "";
  if ((required && !result) || result.length > max)
    throw new BadRequestException("Check the length of the submitted fields.");
  return result;
}
