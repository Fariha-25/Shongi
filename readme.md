# Shongi

An Aethermind Hackathon 2026 project. Shongi helps older adults keep track of medication reminders and stay connected through scheduled check-ins and an AI companion.

## Run the server

Use Node.js 26, the version used for development. Run these commands in PowerShell from the repository root.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Check [server health](http://127.0.0.1:3000/health). The development server listens on `127.0.0.1:3000` and stores data under `.data/shongi` using embedded PostgreSQL. To use an external PostgreSQL instance, set `DATABASE_URL`. Copy `.env.example` to `.env` to configure development settings.

Open the [Shongi web app](http://127.0.0.1:3000/app/) to explore a sample day or create an account. The dashboard connects to the same local server for medication schedules, check-ins, and the text companion. The scanning and ordering pages show their current availability.

For a hackathon demo, select **Play conversation** on Today to show the silent footage of two older adults talking. The clip is by [Yan Krukau via Pexels](https://www.pexels.com/video/a-senior-couple-talking-while-holding-hands-6818204/) and is used under the [Pexels license](https://www.pexels.com/license/).

Open [Talk with Shongi](http://127.0.0.1:3000/app/#companion) and select **Play greeting** to hear the AI companion. The bundled greeting and mouth animation work without signing in or setting up the AI provider. Signed-in users can read a generated reply aloud when their device has a matching local Bangla or English speech voice. The page keeps the reply in text if speech is unavailable. The companion avatar uses the bundled Three.js r180 build and its MIT license.

Run `npm.cmd test` to build and run the HTTP integration test against a fresh in-memory database.

## First API slice

Send the returned token as `Authorization: Bearer <token>` on authenticated routes. Times for medication reminders are local to the account. Check-in timestamps include a UTC offset.

| Method and path | Purpose | Example JSON body |
| --- | --- | --- |
| `POST /auth/register` | Create an account and sign in | `{"email":"maya@example.test","password":"long demo password","displayName":"Maya","timezone":"Asia/Dhaka","language":"bn"}` |
| `POST /auth/login` | Start a session | `{"email":"maya@example.test","password":"long demo password"}` |
| `DELETE /auth/session` | Sign out of the current session | |
| `GET /today` | Get the account's local date, daily medication schedule, dose status, and upcoming human check-ins | |
| `POST /medications` · `PUT /medications/:id` | Add or edit a medication schedule with one daily reminder time | `{"label":"Example medicine","reminderTime":"09:30"}` |
| `DELETE /medications/:id` | Remove the daily schedule and its confirmations | |
| `PUT /medications/:id/confirmations/:date` | Record a self-reported dose for a local `YYYY-MM-DD` date. Retrying preserves the original confirmation | |
| `POST /check-ins` · `PUT /check-ins/:id` | Schedule or edit a planned call with a named person | `{"contactName":"Family member","scheduledAt":"<future ISO 8601 timestamp with offset>"}` |
| `DELETE /check-ins/:id` | Cancel a planned call | |
| `POST /companion/reply` | Get an AI text reply in the preferred account language. The request can include up to eight recent messages as `history` | `{"message":"আজ একটু কথা বলতে চাই"}` |

The companion endpoint requires both `OPENAI_API_KEY` and `OPENAI_MODEL`. Companion messages and replies are processed by the configured AI provider. Shongi does not persist conversation transcripts in its database. Prescription and medication schedule records are never included in the companion request.

## Next milestones

The current server stores schedules and planned calls. The next release needs app-side reminder delivery, trusted-contact permissions, companion voice, MedEx lookup using authorized data access, and pharmacist verification before automatic ordering. Use test accounts and sample data while developing this first slice.
