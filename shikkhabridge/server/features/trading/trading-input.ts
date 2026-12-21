import { BadRequestException } from "@nestjs/common";
import { str } from "../../shared/fields";

export function integer(
  value: unknown,
  min: number,
  max: number,
  label: string,
) {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  )
    throw new BadRequestException(
      label + " must be between " + min + " and " + max + ".",
    );
  return value;
}

export const money = (value: unknown, label: string, min = 1) =>
  integer(value, min, 10_000_000, label);

export function optionalMoney(value: unknown, label: string) {
  return value === undefined || value === null || value === ""
    ? null
    : money(value, label);
}

export function attachment(
  value: unknown,
  mime: string,
  limit: number,
  optional = false,
) {
  if (optional && !value) return null;
  const data = str(value, Math.ceil(limit / 3) * 4 + 45);
  const match = new RegExp(
    "^data:(" + mime + ");base64,([A-Za-z0-9+/]+={0,2})$",
  ).exec(data);
  if (!match)
    throw new BadRequestException("Choose a supported attachment type.");
  const bytes = Buffer.from(match[2], "base64");
  if (
    !bytes.length ||
    bytes.length > limit ||
    bytes.toString("base64") !== match[2]
  )
    throw new BadRequestException("The attachment is too large or invalid.");
  const valid =
    match[1] === "application/pdf"
      ? bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))
      : match[1] === "image/png"
        ? bytes
            .subarray(0, 8)
            .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        : bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  if (!valid)
    throw new BadRequestException(
      "The attachment does not match its file type.",
    );
  return data;
}
