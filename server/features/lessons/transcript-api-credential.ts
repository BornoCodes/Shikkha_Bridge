import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { DataSource } from "typeorm";
import { TranscriptApiSetting } from "./lessons.model";

const settingId = "transcript-api";
const purpose = Buffer.from("shikkhabridge:transcript-api");

function encryptionKey() {
  const key = Buffer.from(
    process.env.TRANSCRIPT_API_STORAGE_KEY ?? "",
    "base64",
  );
  return key.length === 32 ? key : undefined;
}

@Injectable()
export class TranscriptApiCredential {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  get canSave() {
    return Boolean(encryptionKey());
  }

  async read() {
    const fallback = process.env.TRANSCRIPT_API_KEY?.trim() || undefined;
    const key = encryptionKey();
    if (!key) return fallback;
    const record = await this.db
      .getRepository(TranscriptApiSetting)
      .findOneBy({ id: settingId });
    if (!record) return fallback;
    try {
      const data = Buffer.from(record.encryptedKey, "base64");
      const cipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
      cipher.setAAD(purpose);
      cipher.setAuthTag(data.subarray(12, 28));
      return Buffer.concat([
        cipher.update(data.subarray(28)),
        cipher.final(),
      ]).toString("utf8");
    } catch {
      return fallback;
    }
  }

  async save(value: string) {
    const key = encryptionKey();
    if (!key)
      throw new ServiceUnavailableException(
        "Encrypted key storage is unavailable on this deployment.",
      );
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(purpose);
    const ciphertext = Buffer.concat([
      cipher.update(value, "utf8"),
      cipher.final(),
    ]);
    await this.db.getRepository(TranscriptApiSetting).upsert(
      {
        id: settingId,
        encryptedKey: Buffer.concat([
          iv,
          cipher.getAuthTag(),
          ciphertext,
        ]).toString("base64"),
      },
      ["id"],
    );
  }
}
