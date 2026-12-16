# emi-api

A Node.js and Express 5 service for linking WhatsApp numbers and sending text or media. It uses PostgreSQL and the unofficial Baileys library. WhatsApp account bans or service changes remain possible.

## Setup

- Node.js 20+
- PostgreSQL

Create a PostgreSQL database and user, then set `DB_HOST`, `DB_PORT` (default `5432`), `DB_USER`, `DB_PASSWORD`, and `DB_NAME` in `.env`. On startup, the app creates the required tables and index if missing. The database user needs permission to create tables and indexes.

```bash
npm install
npm run build:css
npm run dev
```

Use `npm start` for production. Existing MySQL data is not migrated automatically.

## Pages and API

- `/` and `/docs/` - API documentation
- `/app/` - account signup, API-key login, and WhatsApp linking
- `/admin/` - admin dashboard when configured
- API reference: [/docs/](/docs/)

## Security and known limits

Keep API keys and `auth/` session files private; back up both the PostgreSQL database and `auth/`. Use HTTPS for public deployments. Baileys is unofficial, and incoming WhatsApp LID sender IDs are not reliably normalized to phone numbers.
