import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Put, Req } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Accounts, type SessionRequest } from './accounts.js';
import { Database } from './database.js';
import { parse } from './validation.js';

const medicationInput = z.object({
  label: z.string().trim().min(1).max(120),
  reminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:mm'),
});
const checkInInput = z.object({
  contactName: z.string().trim().min(1).max(80),
  scheduledAt: z.iso.datetime({ offset: true }).refine(value => Date.parse(value) > Date.now(), 'Choose a future time'),
});
const medicationFields = 'm.id, m.label, to_char(m.reminder_time, \'HH24:MI\') AS "reminderTime"';
const checkInFields = 'id, contact_name AS "contactName", scheduled_at AS "scheduledAt"';

@Controller()
export class CareController {
  constructor(private readonly accounts: Accounts, private readonly database: Database) {}

  @Get('today')
  async today(@Req() request: SessionRequest) {
    const account = await this.accounts.requireSession(request);
    const [{ date }] = await this.database.query<{ date: string }>(
      "SELECT to_char(now() AT TIME ZONE $1, 'YYYY-MM-DD') AS date", [account.timezone],
    );
    const [medications, upcomingCheckIns] = await Promise.all([
      this.database.query(`
        SELECT ${medicationFields}, d.confirmed_at AS "confirmedAt",
          CASE WHEN d.confirmed_at IS NULL THEN 'unconfirmed' ELSE 'taken' END AS status
        FROM medications m LEFT JOIN dose_confirmations d ON d.medication_id = m.id AND d.scheduled_date = $2::date
        WHERE m.account_id = $1 ORDER BY m.reminder_time, m.id
      `, [account.id, date]),
      this.database.query(`
        SELECT ${checkInFields} FROM check_ins WHERE account_id = $1 AND scheduled_at >= now()
        ORDER BY scheduled_at, id LIMIT 20
      `, [account.id]),
    ]);
    return { date, timezone: account.timezone, medications, upcomingCheckIns };
  }

  @Post('medications')
  async addMedication(@Req() request: SessionRequest, @Body() body: unknown) {
    const account = await this.accounts.requireSession(request);
    const input = parse(medicationInput, body);
    const [medication] = await this.database.query(`
      INSERT INTO medications AS m (id, account_id, label, reminder_time)
      VALUES ($1, $2, $3, $4) RETURNING ${medicationFields}
    `, [randomUUID(), account.id, input.label, input.reminderTime]);
    return medication;
  }

  @Put('medications/:id')
  async updateMedication(@Req() request: SessionRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const account = await this.accounts.requireSession(request);
    const input = parse(medicationInput, body);
    const [medication] = await this.database.query(`
      UPDATE medications m SET label = $3, reminder_time = $4
      WHERE id = $1 AND account_id = $2 RETURNING ${medicationFields}
    `, [id, account.id, input.label, input.reminderTime]);
    if (!medication) throw new NotFoundException('Medication not found');
    return medication;
  }

  @Delete('medications/:id')
  @HttpCode(204)
  async removeMedication(@Req() request: SessionRequest, @Param('id', ParseUUIDPipe) id: string) {
    const [removed] = await this.database.query('DELETE FROM medications WHERE id = $1 AND account_id = $2 RETURNING id',
      [id, (await this.accounts.requireSession(request)).id]);
    if (!removed) throw new NotFoundException('Medication not found');
  }

  @Put('medications/:id/confirmations/:date')
  async confirmDose(@Req() request: SessionRequest, @Param('id', ParseUUIDPipe) id: string, @Param('date') value: string) {
    const account = await this.accounts.requireSession(request);
    const date = parse(z.iso.date(), value);
    const [confirmation] = await this.database.query(`
      INSERT INTO dose_confirmations AS d (medication_id, scheduled_date)
      SELECT id, $3::date FROM medications WHERE id = $1 AND account_id = $2
        AND $3::date BETWEEN (created_at AT TIME ZONE $4)::date AND (now() AT TIME ZONE $4)::date
      ON CONFLICT (medication_id, scheduled_date) DO UPDATE SET confirmed_at = d.confirmed_at
      RETURNING medication_id AS "medicationId", to_char(scheduled_date, 'YYYY-MM-DD') AS date,
                confirmed_at AS "confirmedAt", 'taken' AS status
    `, [id, account.id, date, account.timezone]);
    if (!confirmation) throw new NotFoundException('Scheduled dose not found for that date');
    return confirmation;
  }

  @Post('check-ins')
  async addCheckIn(@Req() request: SessionRequest, @Body() body: unknown) {
    const account = await this.accounts.requireSession(request);
    const input = parse(checkInInput, body);
    const [checkIn] = await this.database.query(`
      INSERT INTO check_ins (id, account_id, contact_name, scheduled_at)
      VALUES ($1, $2, $3, $4) RETURNING ${checkInFields}
    `, [randomUUID(), account.id, input.contactName, input.scheduledAt]);
    return checkIn;
  }

  @Put('check-ins/:id')
  async rescheduleCheckIn(@Req() request: SessionRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const account = await this.accounts.requireSession(request);
    const input = parse(checkInInput, body);
    const [checkIn] = await this.database.query(`
      UPDATE check_ins SET contact_name = $3, scheduled_at = $4
      WHERE id = $1 AND account_id = $2 RETURNING ${checkInFields}
    `, [id, account.id, input.contactName, input.scheduledAt]);
    if (!checkIn) throw new NotFoundException('Check-in not found');
    return checkIn;
  }

  @Delete('check-ins/:id')
  @HttpCode(204)
  async cancelCheckIn(@Req() request: SessionRequest, @Param('id', ParseUUIDPipe) id: string) {
    const [removed] = await this.database.query('DELETE FROM check_ins WHERE id = $1 AND account_id = $2 RETURNING id',
      [id, (await this.accounts.requireSession(request)).id]);
    if (!removed) throw new NotFoundException('Check-in not found');
  }
}
