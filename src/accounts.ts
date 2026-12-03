import { Body, ConflictException, Controller, Delete, HttpCode, Injectable, Post, Req, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { z } from 'zod';
import { Database } from './database.js';
import { parse } from './validation.js';

const deriveKey = promisify(scrypt);
const credentials = z.object({
  email: z.email().max(254).transform(email => email.toLowerCase()),
  password: z.string().min(12).max(128),
});
const registration = credentials.extend({
  displayName: z.string().trim().min(1).max(80),
  language: z.enum(['bn', 'en']).default('bn'),
  timezone: z.string().regex(/^[A-Za-z]/).max(80).refine(value => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, 'Use a valid IANA time zone').default('Asia/Dhaka'),
});

export type Account = { id: string; displayName: string; timezone: string; language: 'bn' | 'en' };
export type SessionRequest = { headers: { authorization?: string } };
const accountFields = 'id, display_name AS "displayName", timezone, language';
const sessionAccountFields = 'a.id, a.display_name AS "displayName", a.timezone, a.language';

function tokenHash(request: SessionRequest) {
  const token = /^Bearer ([a-f0-9]{64})$/i.exec(request.headers.authorization ?? '')?.[1];
  if (!token) throw new UnauthorizedException('A valid session token is required');
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class Accounts {
  constructor(private readonly database: Database) {}

  async register(input: z.output<typeof registration>) {
    const salt = randomBytes(16).toString('hex');
    const hash = await deriveKey(input.password, salt, 64) as Buffer;
    const [account] = await this.database.query<Account>(`
      INSERT INTO accounts (id, email, password_hash, display_name, timezone, language)
      VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (email) DO NOTHING RETURNING ${accountFields}
    `, [randomUUID(), input.email, `${salt}:${hash.toString('hex')}`, input.displayName, input.timezone, input.language]);
    if (!account) throw new ConflictException('An account already uses this email address');
    return this.createSession(account);
  }

  async login(input: z.output<typeof credentials>) {
    const [account] = await this.database.query<Account & { passwordHash: string }>(`
      SELECT ${accountFields}, password_hash AS "passwordHash" FROM accounts WHERE email = $1
    `, [input.email]);
    const [salt, hash] = (account?.passwordHash ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':');
    const derived = await deriveKey(input.password, salt, 64) as Buffer;
    if (!timingSafeEqual(derived, Buffer.from(hash, 'hex')) || !account) {
      throw new UnauthorizedException('Invalid email address or password');
    }
    const { passwordHash, ...profile } = account;
    return this.createSession(profile);
  }

  async requireSession(request: SessionRequest) {
    const [account] = await this.database.query<Account>(`
      SELECT ${sessionAccountFields} FROM accounts a JOIN sessions s ON a.id = s.account_id
      WHERE s.token_hash = $1 AND s.expires_at > now()
    `, [tokenHash(request)]);
    if (!account) throw new UnauthorizedException('Session is invalid or expired');
    return account;
  }

  async logout(request: SessionRequest) {
    await this.database.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash(request)]);
  }

  private async createSession(account: Account) {
    const token = randomBytes(32).toString('hex');
    const [session] = await this.database.query<{ expiresAt: Date }>(`
      INSERT INTO sessions (token_hash, account_id, expires_at) VALUES ($1, $2, now() + interval '7 days')
      RETURNING expires_at AS "expiresAt"
    `, [createHash('sha256').update(token).digest('hex'), account.id]);
    return { account, token, expiresAt: session.expiresAt };
  }
}

@Controller('auth')
export class AuthController {
  constructor(private readonly accounts: Accounts) {}

  @Post('register')
  register(@Body() body: unknown) {
    return this.accounts.register(parse(registration, body));
  }

  @Post('login')
  @HttpCode(200)
  login(@Body() body: unknown) {
    return this.accounts.login(parse(credentials, body));
  }

  @Delete('session')
  @HttpCode(204)
  logout(@Req() request: SessionRequest) {
    return this.accounts.logout(request);
  }
}
