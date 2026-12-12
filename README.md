# WhatsApp REST API

A small REST API that lets your own software send and receive WhatsApp messages through a linked WhatsApp number. Built with Node.js, Express 5, MySQL and [Baileys](https://github.com/WhiskeySockets/Baileys).

Typical use: your system calculates a report (for example milk collection totals or a business summary), then calls this API to deliver it to a client on WhatsApp.

> **Risk:** Baileys is an unofficial library. WhatsApp can ban numbers that use it, and sending can break after WhatsApp updates. Use a dedicated number, test with a spare number first, and only message people who agreed to receive messages.

---

## Concepts

- **Instance:** one linked WhatsApp number. Each instance has its own saved session (`auth/<id>/`) and its own API key.
- **API key:** sent as `Authorization: Bearer <key>`. Only a SHA-256 hash is stored in the database. The plain key is shown once, when the instance is created.
- **Webhook:** a URL on your own system. When someone messages the linked number, the API POSTs the message to it.

```
Your system --(API key + request)--> This API --(Baileys)--> WhatsApp
Your system <--(webhook)------------ This API <-------------- WhatsApp
```

---

## Requirements

- Node.js 20 or newer
- MySQL 8 (or MariaDB)
- A spare WhatsApp number to link

---

## Current implementation status

The following features are implemented:

- WhatsApp instance sessions and QR linking
- MySQL-backed instances and API-key authentication
- Text, media, and number-check endpoints
- Incoming-message webhooks and message logging
- Random send delays with a per-instance queue limit
- Per-instance rate limiting for send endpoints
- SSRF protection for remote media URLs
- Graceful shutdown for the HTTP server and database pool

The following items are **not implemented yet**:

- PM2 configuration or another process-manager setup
- Nginx/Apache configuration and HTTPS setup
- Automated tests and CI
- Automated database migrations or schema setup
- Verified handling of WhatsApp LID sender identifiers
- Repeat/retry delivery for failed webhooks
- Automated backups for MySQL or `auth/`

Do not assume the project is production-ready until deployment and monitoring are configured. WhatsApp account bans and unofficial API changes remain possible.

---

## Installation

```bash
npm install
npm run build:css
```

The client UI uses Tailwind CSS. Its source is `src/client-ui/input.css`, and the compiled stylesheet served by the app is `src/client-ui/styles.css`. Run `npm run build:css` after changing the UI markup or Tailwind input styles.

The package manifest uses `latest` dependency ranges; `package-lock.json` records the installed versions. Use `npm ci` to install the locked versions consistently.

Baileys is a major compatibility concern: a later major or minor release may change WhatsApp behavior or break contact ID handling. Test any dependency upgrade against a spare number before deploying it.

The relevant package metadata currently includes:

```json
{
  "type": "module",
  "main": "src/index.js",
  "scripts": {
    "start": "node src/index.js",
    "dev": "node --watch src/index.js",
    "create-instance": "node scripts/create-instance.js",
    "build:css": "tailwindcss -i ./src/client-ui/input.css -o ./src/client-ui/styles.css --minify"
  }
}
```

---

## Configuration

Create a `.env` file in the project root (never commit it):

```env
NODE_ENV=development
PORT=3000

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=whatsapp
DB_PASSWORD=change_me
DB_NAME=whatsapp_api

# Where Baileys sessions are stored. Never serve or expose this folder.
AUTH_DIR=./auth
LOG_LEVEL=info

# Per-instance send protection
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX=30
SEND_DELAY_MIN_MS=2000
SEND_DELAY_MAX_MS=6000
SEND_QUEUE_MAX=20

# Public self-signup (disabled unless explicitly enabled)
SIGNUP_ENABLED=false
SIGNUP_CODE=
MAX_INSTANCES=20
UNLINKED_TTL_HOURS=24
```

`.gitignore`:

```
node_modules/
auth/
.env
```

---

## Database

Run this once in MySQL:

```sql
CREATE DATABASE IF NOT EXISTS whatsapp_api
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'whatsapp'@'localhost' IDENTIFIED BY 'change_me';
GRANT ALL PRIVILEGES ON whatsapp_api.* TO 'whatsapp'@'localhost';
FLUSH PRIVILEGES;

USE whatsapp_api;

CREATE TABLE IF NOT EXISTS instances (
  id            VARCHAR(32)  NOT NULL PRIMARY KEY,
  api_key_hash  CHAR(64)     NOT NULL UNIQUE,
  name          VARCHAR(100) NOT NULL,
  webhook_url   VARCHAR(500) NULL,
  status        VARCHAR(20)  NOT NULL DEFAULT 'created',
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS message_log (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  instance_id VARCHAR(32)     NOT NULL,
  direction   ENUM('in','out') NOT NULL,
  phone       VARCHAR(30)     NOT NULL,
  type        VARCHAR(20)     NOT NULL,
  status      VARCHAR(20)     NOT NULL,
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_log_instance_date (instance_id, created_at),
  CONSTRAINT fk_log_instance FOREIGN KEY (instance_id)
    REFERENCES instances (id) ON DELETE CASCADE
) ENGINE=InnoDB;
```

Use a strong password and put the same one in `.env`.

---

## Creating an instance

```bash
npm run create-instance -- "Milk reports"          # random id
npm run create-instance -- "Milk reports" myid     # your own id
```

The command prints the instance id and the API key **once**. Save the key. It cannot be recovered, only replaced.

**Replacing a lost key** (any long random string you choose, at least 40 characters):

```sql
UPDATE instances
SET api_key_hash = SHA2('wa_your_new_long_random_key', 256)
WHERE id = 'myid';
```

The new key is exactly `wa_your_new_long_random_key`. No restart is needed.

Existing instances are loaded from MySQL when the server starts. Instances created from the admin dashboard or public signup are started immediately without restarting.

---

## Running

```bash
npm run dev      # development, restarts on file changes
npm start        # production (use PM2, see Deployment)
```

On boot the server connects to MySQL, starts every instance from the `instances` table, then listens on `PORT`.

---

## Linking a number

1. Start the server.
2. Call `GET /api/v2/qr`. It returns a QR code as a data URL.
3. Open the data URL in a browser (paste it into the address bar), or render it in an `<img src="...">`.
4. On the phone: WhatsApp, then **Linked Devices**, then **Link a device**, and scan the QR.
5. `GET /api/v2/instance` now shows `connected: true` and the phone number.

The QR changes about every 20 seconds, so poll `/qr` until the instance is connected. The session is saved in `auth/<id>/`, so after a restart the instance reconnects without a new QR.

---

## API reference

Base path: `/api/v2`

All endpoints require:

```
Authorization: Bearer <api key>
```

`GET /health` and the signup endpoints below are public. All `/api/v2` endpoints require an API key.

### Public signup and client app

The Tailwind-styled client app is served at `/app/`. Signup is disabled by default; enable it with `SIGNUP_ENABLED=true`. Set `SIGNUP_CODE` to require an invite code, or leave it empty to allow signup without one. `MAX_INSTANCES` caps the total number of instance rows, and defaults to `20`. `UNLINKED_TTL_HOURS` controls how long an unlinked signup can remain before cleanup, and defaults to `24`.

- `GET /api/signup/config` reports whether signup is enabled and whether an invite code is required.
- `POST /api/signup` accepts `{ "name": "...", "code": "...", "accept": true }` and returns `{ "success": true, "apiKey": "..." }`. `code` may be omitted when no invite code is configured.

The new API key is shown once in the browser. Save it before dismissing the key box; the app keeps it only in `sessionStorage` for the current browser session. Signup-created accounts cannot set a webhook URL. Signup records that have not linked a WhatsApp number are deleted by the hourly cleanup after the configured TTL. Linked signup accounts and pre-existing instances are not removed by that cleanup.

The signup form requires acknowledging that this is an unofficial method, the number can be banned, and only expected/consented messages should be sent.

### Phone number format

Numbers must be in international format with no leading zero, for example `254712345678`. Spaces, `+` and dashes are stripped. A number starting with `0` (such as `0712345678`) is rejected on purpose, because guessing the country code could message the wrong person.

### GET /instance

Connection status of the linked number.

```json
{ "success": true, "connected": true, "status": "connected", "phone": "254712345678" }
```

`status` is one of `connecting`, `waiting_qr`, `connected`, `disconnected`, `logged_out`.

### GET /qr

When not connected:

```json
{ "success": true, "connected": false, "status": "waiting_qr", "qr": "data:image/png;base64,..." }
```

`qr` is `null` for a moment while the socket starts. Poll every few seconds.

When already connected:

```json
{ "success": true, "connected": true }
```

### POST /send-text

```json
{ "to": "254712345678", "message": "Hello" }
```

Response:

```json
{ "success": true, "id": "3EB0..." }
```

`message` is required, up to 4096 characters.

### POST /send-media

Provide **either** `url` **or** `base64`, not both.

| Field | Required | Notes |
|---|---|---|
| `to` | yes | International number |
| `type` | yes | `image`, `video`, `audio` or `document` |
| `url` | one of | Public `http` or `https` link |
| `base64` | one of | Plain base64 or a `data:...;base64,` URL |
| `caption` | no | Up to 1024 characters (image, video, document) |
| `fileName` | no | Recommended for documents, for example `report.pdf` |
| `mimetype` | no | Guessed from the file name when omitted |

Image by URL:

```json
{ "to": "254712345678", "type": "image", "url": "https://example.com/photo.jpg", "caption": "Today's delivery" }
```

PDF report as base64:

```json
{
  "to": "254712345678",
  "type": "document",
  "base64": "JVBERi0xLjQK...",
  "fileName": "report-december.pdf",
  "caption": "Your December report"
}
```

Limits: 16 MB per file. URLs that point to private or internal addresses are rejected (SSRF protection), and redirects are not followed.

Response: `{ "success": true, "id": "3EB0..." }`

### POST /check-number

```json
{ "number": "254712345678" }
```

```json
{ "success": true, "number": "254712345678", "exists": true }
```

### POST /logout

Unlinks the number from WhatsApp and deletes its saved session. The instance then restarts with a fresh QR, so the same API key can be used to link a new number.

```json
{ "success": true, "message": "Logged out" }
```

### DELETE /instance

Deletes the authenticated account, WhatsApp session, and associated message log. This cannot be undone.

```json
{ "success": true }
```

### Errors

Every error has the same shape: `{ "error": "message" }`.

| Status | Meaning |
|---|---|
| 400 | Invalid JSON body |
| 401 | Missing or invalid API key |
| 404 | Unknown route or instance |
| 409 | Instance is not connected to WhatsApp |
| 413 | Payload or media file too large |
| 422 | Validation failed (bad number, missing field, bad URL) |
| 502 | WhatsApp rejected or failed the request |
| 500 | Unexpected server error |

---

## Webhooks

When a message arrives on the linked number, the API sends a `POST` with JSON to the instance's `webhook_url`.

Set it in MySQL (takes effect immediately, no restart):

```sql
UPDATE instances SET webhook_url = 'https://yourcompany.com/api/whatsapp/incoming' WHERE id = 'myid';
```

Payload:

```json
{
  "event": "message",
  "instanceId": "myid",
  "messageId": "3EB0...",
  "from": "254712345678",
  "type": "text",
  "text": "milk 25",
  "timestamp": 1765440000
}
```

- `text` is `null` for messages without text, such as voice notes. Photos and documents use their caption.
- `timestamp` is Unix time in seconds.
- Ignored: messages you sent yourself, group chats, status updates, and old history that WhatsApp replays after reconnecting.
- The request has a 5 second timeout. If your server is down or slow, the failure is logged and the API keeps running. Failed deliveries are **not** retried.
- Every incoming message is also written to `message_log` (sender and type only, not the text).

For testing, https://webhook.site gives you a free temporary URL that displays each request.

### Known issue: sender IDs (LID)

WhatsApp is moving to hidden identifiers called LIDs. For some contacts, `from` can be a long number that is not a phone number. If you see this, log `msg.key` for one incoming message and check whether Baileys supplies the real phone number in a field such as `remoteJidAlt`. Field names differ between Baileys versions, so confirm them in the Baileys README rather than assuming. If no phone number is provided, match replies to your users in your own system, for example by remembering the ID from the first reply or asking users to include their account number in the message.

---

## Project structure

```
whatsapp-api/
├── src/
│   ├── index.js                    # boot: connect DB, start instances, listen
│   ├── app.js                      # builds the Express app
│   ├── config/index.js             # reads .env
│   ├── db/pool.js                  # MySQL connection pool
│   ├── routes/v2.js                # URL -> controller
│   ├── controllers/                # read the request, return JSON
│   ├── services/
│   │   ├── instanceManager.js      # Baileys sockets, QR, reconnect
│   │   ├── message.service.js      # sending logic and logging
│   │   └── webhook.service.js      # incoming messages -> webhook
│   ├── repositories/               # SQL only
│   ├── middleware/                 # auth, validate, errorHandler
│   ├── validators/                 # zod schemas for request bodies
│   └── utils/                      # phone, media, apiKey, AppError, logger
├── scripts/create-instance.js
├── auth/                           # WhatsApp sessions (git-ignored)
└── .env
```

Request flow:

```
Request -> middleware (auth, validation) -> controller -> service -> repository
```

Controllers contain no logic, repositories contain no business rules. Services throw `AppError(message, status)` and `errorHandler` turns it into JSON.

---

## Security notes

- API keys are random (256 bits) and only their SHA-256 hash is stored.
- `auth/` holds live WhatsApp sessions. Anyone with a copy can use the number. Never commit it, serve it, or log its contents.
- The Authorization header is redacted in logs, and Baileys' own logger is silent.
- Instance ids are restricted to letters, numbers, `-` and `_`, because they become folder names.
- Database queries use prepared statements.
- Error responses never include stack traces or internals.

---

## Status and roadmap

Done:

- Instance manager: sockets, QR, saved sessions, auto-reconnect (not on logout), boot loading
- Database, hashed API keys, Bearer auth
- Endpoints: `/instance`, `/qr`, `/send-text`, `/send-media`, `/check-number`, `/logout`
- Incoming messages, webhook delivery, message log
- Per-instance rate limiting and queued send delays
- SSRF and media-size protection
- Optional public self-signup and `/app/` client UI
- Signup-account cleanup for unlinked accounts and authenticated account deletion

Not done yet:

- **Deployment:** PM2 configuration, Nginx/Apache configuration, HTTPS, monitoring, and backup instructions.
- **Testing:** no automated test suite or CI workflow is included.
- **Database setup:** no migration tooling or automatic schema creation is included.
- **Webhook retries:** failed webhook deliveries are logged and not retried.
- **Dependency reproducibility:** dependencies use `latest` and no lockfile is currently committed.
- **Sender ID (LID) handling:** incoming identifiers are not normalized to a confirmed real phone number because Baileys behavior varies by version and event.

---

## Deployment (planned)

Covered in the next steps:

- **PM2:** run `src/index.js` with automatic restart on crash and on reboot.
- **Nginx and HTTPS:** reverse proxy to `localhost:3000` with a Let's Encrypt certificate. The app already uses `trust proxy` so rate limiting sees real client IPs.
- **Backups:** the `auth/` folder is the only thing that keeps numbers linked. Back it up regularly (while the server is running a copy is fine, but prefer a quick stop or a snapshot), store it encrypted and off the server, and back up MySQL as well. Without `auth/`, every number must be re-linked by scanning a QR again.

---

## Troubleshooting

| Problem | Likely cause |
|---|---|
| `Instance not found` | The instance row does not exist, or the server was not restarted after creating it |
| `401 Invalid or missing API key` | Header must be `Authorization: Bearer <key>` (with the word `Bearer`). Check for extra spaces or quotes. |
| `409 Instance is not connected` | The number is not linked, or is reconnecting. Check `GET /instance`. |
| QR appears again after restart | The session was not saved. Check that `auth/<id>/` contains `creds.json`. |
| `ER_ACCESS_DENIED` or `ECONNREFUSED` at boot | Wrong DB password in `.env`, or MySQL is not running |
| Webhook receives nothing | Server not restarted after code change, `webhook_url` still a placeholder, or the message was sent from the linked phone itself (ignored) |
| PowerShell shows `Oops, something went wrong` | PSReadLine bug from pasting many lines. Run `clear` and paste one command at a time, or use Postman. |
| `curl` behaves oddly in PowerShell | Use `curl.exe` or `Invoke-RestMethod` |

### Example request in PowerShell

```powershell
$h = @{ Authorization = "Bearer wa_YOUR_KEY" }
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/v2/send-text -Headers $h -ContentType 'application/json' -Body '{"to":"254712345678","message":"Hello"}'
```

### Example request in Node.js

```js
const res = await fetch('https://your-domain.com/api/v2/send-text', {
  method: 'POST',
  headers: {
    Authorization: 'Bearer wa_YOUR_KEY',
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ to: '254712345678', message: 'Weekly report: 38 litres delivered' }),
});
console.log(await res.json()); // { success: true, id: '3EB0...' }
```