import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { DataSource } from "typeorm";
import bcrypt from "bcrypt";
import { AppModule } from "./app.module";
import { Account } from "./features/accounts/accounts.model";

async function main() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  app.enableShutdownHooks();
  app.use("/api/trading", (_req: unknown, res: { setHeader: (name: string, value: string) => void }, next: () => void) => {
    res.setHeader("Cache-Control", "private, no-store");
    next();
  });
  app.use("/api/trading", (_req: unknown, res: { setHeader: (name: string, value: string) => void }, next: () => void) => {
    res.setHeader("Cache-Control", "private, no-store");
    next();
  });
  app.useBodyParser("json", { limit: "1400kb" });
  app.useBodyParser("urlencoded", { extended: true, limit: "256kb" });
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase(),
    password = process.env.ADMIN_PASSWORD;
  if (email && password && password.length >= 12) {
    const accounts = app.get(DataSource).getRepository(Account);
    if (!(await accounts.existsBy({ email })))
      await accounts.save({
        email,
        password: await bcrypt.hash(password, 12),
        name: "Platform Admin",
        role: "admin",
        approved: true,
      });
  }
  await app.listen(Number(process.env.API_PORT) || 3001, "0.0.0.0");
}
void main();
