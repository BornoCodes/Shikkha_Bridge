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
  const ds = app.get(DataSource);
  const accounts = ds.getRepository(Account);
  if ((await accounts.count()) === 0) {
    const hashStudent = await bcrypt.hash("student1234", 12);
    const hashTeacher = await bcrypt.hash("teacher1234", 12);
    const hashAdmin = await bcrypt.hash("admin12345678", 12);
    await accounts.save([
      { email: "student@shikkhabridge.local", password: hashStudent, name: "Ayesha Rahman", role: "student", approved: true },
      { email: "teacher@shikkhabridge.local", password: hashTeacher, name: "Tariqul Islam", role: "teacher", approved: true },
      { email: "admin@shikkhabridge.local", password: hashAdmin, name: "Platform Admin", role: "admin", approved: true },
    ]);
  }
  const marketCount = await ds.query("SELECT COUNT(*) AS c FROM market_post").catch(() => [{ c: 1 }]);
  if (Number(marketCount?.[0]?.c || 0) === 0) {
    await ds.query(
      `INSERT IGNORE INTO market_post (id, title, subject, description, status, threshold, basePrice, createdAt) VALUES
      ('seed-post-1', 'HSC Physics: Work, Energy & Power Notes', 'Physics', 'Complete formula sheet + solved board questions.', 'bidding', 10, 150, NOW()),
      ('seed-post-2', 'Organic Chemistry Reaction Mechanisms', 'Chemistry', 'SN1, SN2, E1, E2 mechanisms with examples.', 'requested', 10, 120, NOW()),
      ('seed-post-3', 'Linear Equations & Systems Revision', 'Mathematics', 'Step-by-step worked examples and practice set.', 'bidding', 10, 100, NOW())`,
    ).catch(() => {});
  }
  await app.listen(Number(process.env.API_PORT) || 3001, "0.0.0.0");
}
void main();
