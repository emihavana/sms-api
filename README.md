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

Use `npm start` for production. Existing MySQL data is not migrated automatically. Existing unowned instances can be claimed once from `/app/` using their API key.

## Pages and API

- `/` and `/docs/` - API documentation
- `/app/` - email/password signup/login, then create an instance or claim one using its API key
- `/admin/` - admin dashboard when configured
- API reference: [/docs/](/docs/)

## Security and known limits

Website sessions use an HttpOnly cookie and expire after 14 days. API keys remain for server-to-server requests. Passwords are hashed; email verification and password reset are not provided. Keep keys and `auth/` session files private, and back up both PostgreSQL and `auth/`. Use HTTPS publicly. Baileys is unofficial, and incoming WhatsApp LID sender IDs are not reliably normalized to phone numbers.
