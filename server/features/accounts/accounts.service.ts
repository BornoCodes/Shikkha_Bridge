import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { InjectDataSource } from "@nestjs/typeorm";
import bcrypt from "bcrypt";
import { DataSource } from "typeorm";
import { Account } from "./accounts.model";

import { str } from "../../shared/fields";

@Injectable()
export class AuthService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly jwt: JwtService,
  ) {}
  async auth(header: string | undefined, role?: string) {
    try {
      const token = header?.startsWith("Bearer ") ? header.slice(7) : "";
      const { sub } = await this.jwt.verifyAsync<{ sub: string }>(token);
      const account = await this.db
        .getRepository(Account)
        .findOneBy({ id: sub });
      if (!account) throw new UnauthorizedException();
      if (role && account.role !== role) throw new ForbiddenException();
      if (role && !account.approved) {
        throw new ForbiddenException(
          role === "teacher"
            ? "Your teacher account is awaiting admin approval."
            : "This account is awaiting approval.",
        );
      }
      return account;
    } catch (error) {
      if (error instanceof ForbiddenException) throw error;
      throw new UnauthorizedException();
    }
  }
  profile(account: Account) {
    return {
      name: account.name,
      role: account.role,
      approved: account.approved,
    };
  }

  private async session(account: Account) {
    return {
      ...this.profile(account),
      token: await this.jwt.signAsync({ sub: account.id }),
    };
  }
  async register(input: Record<string, unknown>) {
    const name = str(input.name, 80),
      email = str(input.email, 190).toLowerCase(),
      password = str(input.password, 72);
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      password.length < 8 ||
      Buffer.byteLength(password) > 72
    )
      throw new BadRequestException(
        "Provide a valid email and a password of 8–72 bytes.",
      );
    const role = input.role === "teacher" ? "teacher" : "student";
    const account = this.db.getRepository(Account).create({
      name,
      email,
      password: await bcrypt.hash(password, 12),
      role,
      approved: role === "student",
    });
    try {
      await this.db.getRepository(Account).insert(account);
    } catch (error) {
      if ((error as { code?: string }).code === "ER_DUP_ENTRY")
        throw new ConflictException("Email already registered.");
      throw error;
    }
    return this.session(account);
  }
  async login(input: Record<string, unknown>) {
    const email = str(input.email, 190).toLowerCase(),
      password = str(input.password, 72);
    const account = await this.db.getRepository(Account).findOneBy({ email });
    if (!account || !(await bcrypt.compare(password, account.password)))
      throw new UnauthorizedException("Invalid credentials.");
    return this.session(account);
  }
}
