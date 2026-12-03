import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../dist/app.js';

let app;
let baseUrl;

before(async () => {
  delete process.env.DATABASE_URL;
  delete process.env.OPENAI_MODEL;
  process.env.NODE_ENV = 'test';
  process.env.LOCAL_DATABASE_PATH = 'memory://';
  app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  await app.listen(0, '127.0.0.1');
  baseUrl = await app.getUrl();
});

after(async () => app?.close());

async function request(method, path, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${baseUrl}${path}`, { method, headers, body: body && JSON.stringify(body) });
  return { status: response.status, data: response.status === 204 ? undefined : await response.json() };
}

test('accounts, the daily schedule, dose confirmation, and check-ins work together', async () => {
  assert.deepEqual(await request('GET', '/'), { status: 200, data: { service: 'Shongi API', health: '/health', app: '/app/' } });
  assert.equal((await request('GET', '/health')).status, 200);
  assert.equal((await request('GET', '/today')).status, 401);

  const body = { email: 'maya@example.test', password: 'long demo password', displayName: 'Maya' };
  const registered = await request('POST', '/auth/register', { body });
  assert.equal(registered.status, 201);
  assert.equal(registered.data.account.timezone, 'Asia/Dhaka');
  assert.equal((await request('POST', '/auth/register', { body })).status, 409);
  assert.equal((await request('POST', '/auth/login', { body: { ...body, password: 'incorrect password' } })).status, 401);
  const login = await request('POST', '/auth/login', { body });
  assert.equal(login.status, 200);
  const { token } = login.data;

  assert.equal((await request('POST', '/medications', { token, body: { label: 'Example', reminderTime: '25:00' } })).status, 400);
  const medication = await request('POST', '/medications', { token, body: { label: 'Example', reminderTime: '09:30' } });
  assert.equal(medication.status, 201);
  assert.equal(medication.data.reminderTime, '09:30');
  const medicationPath = `/medications/${medication.data.id}`;
  const checkIn = await request('POST', '/check-ins', { token, body: {
    contactName: 'Sister', scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
  } });
  assert.equal(checkIn.status, 201);

  const today = (await request('GET', '/today', { token })).data;
  assert.equal(today.medications[0].status, 'unconfirmed');
  assert.equal(today.upcomingCheckIns[0].contactName, 'Sister');
  assert.equal(today.weekChecklist.length, 7);
  assert.equal(today.weekChecklist.filter(day => day.isToday).length, 1);

  const markedDay = await request('PUT', `/adherence/${today.date}`, { token });
  assert.equal(markedDay.status, 200);
  assert.equal(markedDay.data.takenOnTime, true);
  assert.equal((await request('GET', '/today', { token })).data.weekChecklist.find(day => day.isToday).takenOnTime, true);
  assert.equal((await request('PUT', '/adherence/2099-01-01', { token })).status, 400);
  assert.equal((await request('DELETE', `/adherence/${today.date}`, { token })).status, 204);
  assert.equal((await request('GET', '/today', { token })).data.weekChecklist.find(day => day.isToday).takenOnTime, false);

  const orderPreview = await request('POST', '/orders/request', { token, body: { medicineName: 'Example', quantity: 2, pharmacy: 'arogga' } });
  assert.equal(orderPreview.status, 200);
  assert.equal(orderPreview.data.directOrderAvailable, false);
  assert.equal(orderPreview.data.checkoutUrl, 'https://www.arogga.com/category-home/medicines');
  assert.equal((await request('POST', '/orders/request', { token, body: { medicineName: 'Example', quantity: 1, pharmacy: 'unknown' } })).status, 400);

  const confirmationPath = `${medicationPath}/confirmations/${today.date}`;
  const confirmations = await Promise.all([
    request('PUT', confirmationPath, { token }),
    request('PUT', confirmationPath, { token }),
  ]);
  assert.equal(confirmations[0].status, 200);
  assert.deepEqual(confirmations[0], confirmations[1]);
  assert.equal((await request('GET', '/today', { token })).data.medications[0].status, 'taken');
  assert.equal((await request('PUT', `${medicationPath}/confirmations/2000-01-01`, { token })).status, 404);

  const other = await request('POST', '/auth/register', { body: { ...body, email: 'other@example.test' } });
  assert.deepEqual((await request('GET', '/today', { token: other.data.token })).data.medications, []);
  assert.equal((await request('PUT', confirmationPath, { token: other.data.token })).status, 404);
  assert.equal((await request('DELETE', `/check-ins/${checkIn.data.id}`, { token: other.data.token })).status, 404);

  assert.equal((await request('POST', '/companion/reply', { token, body: { message: 'Hello' } })).status, 503);
  const edited = await request('PUT', medicationPath, { token, body: { label: 'Example', reminderTime: '10:00' } });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.reminderTime, '10:00');
  const checkInPath = `/check-ins/${checkIn.data.id}`;
  const rescheduled = await request('PUT', checkInPath, { token, body: {
    contactName: 'Brother', scheduledAt: new Date(Date.now() + 172_800_000).toISOString(),
  } });
  assert.equal(rescheduled.status, 200);
  assert.equal((await request('GET', '/today', { token })).data.upcomingCheckIns[0].contactName, 'Brother');
  assert.equal((await request('DELETE', checkInPath, { token })).status, 204);
  assert.equal((await request('DELETE', medicationPath, { token })).status, 204);
  const emptyDay = (await request('GET', '/today', { token })).data;
  assert.deepEqual(emptyDay.medications, []);
  assert.deepEqual(emptyDay.upcomingCheckIns, []);
  assert.equal((await request('DELETE', '/auth/session', { token })).status, 204);
  assert.equal((await request('GET', '/today', { token })).status, 401);
});
