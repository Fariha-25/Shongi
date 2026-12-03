import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { PGlite } from '@electric-sql/pglite';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Pool } from 'pg';

const schema = `
  CREATE TABLE IF NOT EXISTS accounts (
    id uuid PRIMARY KEY,
    email text UNIQUE NOT NULL,
    password_hash text NOT NULL,
    display_name text NOT NULL,
    timezone text NOT NULL,
    language text NOT NULL CHECK (language IN ('bn', 'en'))
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash text PRIMARY KEY,
    account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
  );
  CREATE TABLE IF NOT EXISTS medications (
    id uuid PRIMARY KEY,
    account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    label text NOT NULL,
    reminder_time time NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS dose_confirmations (
    medication_id uuid NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
    scheduled_date date NOT NULL,
    confirmed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (medication_id, scheduled_date)
  );
  CREATE TABLE IF NOT EXISTS check_ins (
    id uuid PRIMARY KEY,
    account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    contact_name text NOT NULL,
    scheduled_at timestamptz NOT NULL
  );
  CREATE TABLE IF NOT EXISTS daily_adherence (
    account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    scheduled_date date NOT NULL,
    taken_on_time boolean NOT NULL DEFAULT true,
    marked_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, scheduled_date)
  );
  CREATE INDEX IF NOT EXISTS medications_account_idx ON medications(account_id);
  CREATE INDEX IF NOT EXISTS check_ins_account_time_idx ON check_ins(account_id, scheduled_at);
`;

@Injectable()
export class Database implements OnModuleInit, OnModuleDestroy {
  private pool?: Pool;
  private embedded?: PGlite;

  async onModuleInit() {
    if (process.env.DATABASE_URL) {
      this.pool = new Pool({ connectionString: process.env.DATABASE_URL });
      await this.pool.query(schema);
      return;
    }

    if (process.env.NODE_ENV === 'production') {
      throw new Error('DATABASE_URL is required in production');
    }

    const path = process.env.LOCAL_DATABASE_PATH ?? '.data/shongi';
    if (path !== 'memory://') await mkdir(dirname(path), { recursive: true });
    const { PGlite: EmbeddedPostgres } = await import('@electric-sql/pglite');
    this.embedded = new EmbeddedPostgres(path);
    await this.embedded.exec(schema);
  }

  async query<T extends Record<string, unknown>>(sql: string, parameters: unknown[] = []): Promise<T[]> {
    if (this.pool) return (await this.pool.query<T>(sql, parameters)).rows;
    if (this.embedded) return (await this.embedded.query<T>(sql, parameters)).rows;
    throw new Error('Database has not been initialized');
  }

  async onModuleDestroy() {
    await this.pool?.end();
    await this.embedded?.close();
  }
}
