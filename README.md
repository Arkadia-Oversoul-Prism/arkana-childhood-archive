# Arkana — The Childhood Archive

A private, mobile-first family archive. Photographs, films, voice notes and
written memories live in one connected family Dropbox folder. This application
is a quiet reading room over that folder: it lists, plays, records and uploads,
but the Dropbox archive remains the single source of truth.

There is **no database**. Nothing is copied to a second store. Originals are
never moved, renamed, overwritten or deleted by the application.

- **Framework:** Next.js 15 (App Router), React 19, TypeScript
- **Storage:** the family Dropbox, via the official Dropbox JavaScript SDK
- **Auth:** one shared family phrase, signed HTTP-only cookie
- **Hosting:** Render Web Service (Node runtime)
- **AI:** none in this release; a disabled server-side seam is reserved for later

---

## Architecture

```
Browser (React 19, no secrets)
   │  HTTPS, same-origin, cookie: arkana_family_session
   ▼
Next.js server on Render
   │  ├─ verifies the signed cookie on every private API call
   │  ├─ mints short-lived Dropbox links (never cached)
   │  └─ streams uploads straight to Dropbox
   ▼
Dropbox API (scoped app, refresh-token auth)
   └─ /ARKANA_CHILDHOOD_ARCHIVE
```

Server modules are split so no Dropbox credential can reach the browser:

| Module | Responsibility |
| --- | --- |
| `lib/config.ts` | Reads every environment variable. Server-only. |
| `lib/auth-token.ts` | HMAC-SHA256 session tokens and constant-time comparison. |
| `lib/auth.ts` | Cookie creation, reading, clearing; session policy. |
| `lib/rate-limit.ts` | In-memory login throttling. |
| `lib/dropbox.ts` | The only place that talks to Dropbox. |
| `lib/paths.ts` | Path normalisation and the approved-folder boundary. |
| `lib/media.ts` | Filename classification and media mapping. |
| `lib/archive.ts` | Media library assembly and link authorisation. |
| `lib/memories.ts` | Portable JSON + Markdown memory records. |
| `lib/timeline.ts` | Chronology and age-at-event arithmetic. |
| `lib/upload.ts` | Upload validation and chunked streaming. |
| `lib/guard.ts`, `lib/http.ts`, `lib/errors.ts` | Auth guard, private responses, error mapping. |
| `lib/shared.ts` | Client-safe types and pure helpers only. |

Client components import **only** `lib/shared.ts`, so the browser bundle contains
no server code and no credentials.

---

## Archive folder mapping

`DROPBOX_ARCHIVE_ROOT` defaults to `/ARKANA_CHILDHOOD_ARCHIVE`.

| Key | Folder | Used for |
| --- | --- | --- |
| `photographs` | `02_PHOTOGRAPHS` | Stills and scans |
| `video` | `03_VIDEO` | Moving memories |
| `audio` | `04_AUDIO` | Voice notes and sound |
| `dailyMemories` | `05_DAILY_MEMORIES` | Written records |
| `milestones` | `06_MILESTONES` | Firsts and thresholds |
| `family` | `07_FAMILY` | Family records |
| `letters` | `08_LETTERS` | Letters kept for later |
| `arkanaContributions` | `09_ARKANA_CONTRIBUTIONS` | Her own additions |
| `memoryIndex` | `10_MEMORY_INDEX` | A guide to the collection |

Media is read only from the three media folders. Memory records are written only
to the five record folders. Nothing outside these folders is ever addressed.

---

## Security model

- **One shared family phrase.** No accounts, no user table, no database.
- **Server-side verification.** The phrase is compared with
  `crypto.timingSafeEqual` over equal-length SHA-256 digests, so comparison time
  does not depend on how many characters matched.
- **Signed session cookie.** `arkana_family_session` is
  `v1.<base64url payload>.<base64url HMAC>`, signed with `SESSION_SECRET`
  (minimum 32 characters). It is `HttpOnly`, `Secure` in production,
  `SameSite=Strict`, `Path=/`, and expires after 14 days.
- **Stateless verification.** The signature, version, issue time and expiry are
  checked on every request. A tampered payload, a wrong secret, a future issue
  time or an expired token is rejected.
- **Logout** clears the cookie immediately.
- **Login throttling.** Five failures per client within fifteen minutes block
  further attempts for fifteen minutes; responses carry `Retry-After`. A
  successful login clears the counter. The store is in-process and resets on
  deploy.
- **No credential in the browser.** Dropbox keys, the refresh token, the family
  phrase and the session secret are read only inside server modules. `lib/shared.ts`
  is the only module the client imports.
- **No credential in URLs.** Token exchange uses a JSON body, not query
  parameters, so secrets do not appear in request logs.
- **Private responses.** Every archive API returns `Cache-Control: no-store`,
  `Vary: Cookie`, and refuses cross-site writes (`Sec-Fetch-Site` check).
- **Temporary links only.** Dropbox links are minted per request, expire on
  Dropbox's schedule, and are never stored or shared between sessions.
- **Boundary checks.** Every path from the browser is normalised and must sit
  directly inside an approved folder. Traversal segments and unknown folders are
  rejected.
- **No destructive calls.** The application never calls Dropbox delete, move or
  rename. Uploads use `add` + `autorename`, so an existing file is never
  replaced.
- **Security headers.** `X-Frame-Options: DENY`, `nosniff`, `no-referrer`, a
  restrictive `Permissions-Policy`, and `poweredByHeader: false`.

---

## Environment variables

Copy `.env.example` to `.env.local` for development. On Render, add the same keys
in **Environment** (they are encrypted at rest).

| Variable | Required | Purpose |
| --- | --- | --- |
| `FAMILY_ACCESS_PASSWORD` | yes | The shared family phrase. |
| `SESSION_SECRET` | yes | 32+ random bytes that sign the session cookie. |
| `DROPBOX_APP_KEY` | yes | Dropbox app key. |
| `DROPBOX_APP_SECRET` | yes | Dropbox app secret. |
| `DROPBOX_REFRESH_TOKEN` | yes | Long-lived refresh token for the archive app. |
| `DROPBOX_ARCHIVE_ROOT` | no | Defaults to `/ARKANA_CHILDHOOD_ARCHIVE`. |
| `ARKANA_BIRTH_DATE` | no | Documented birth date (`YYYY-MM-DD`) for age-at-event. |
| `PORT` | platform | Provided by Render. Never hardcode a port. |

Generate a session secret with:

```bash
openssl rand -base64 48
```

### Creating the Dropbox credentials

1. Create an app at <https://www.dropbox.com/developers/apps> with **scoped
   access** and the `files.content.read`, `files.content.write`,
   `files.metadata.read` and `sharing.read` scopes.
2. Add the redirect URI you will use for the one-time consent.
3. Complete the OAuth code flow once and exchange the code for a refresh token
   (Dropbox's "Generated access token" is short-lived; the refresh token is the
   durable credential).
4. Put the refresh token in `DROPBOX_REFRESH_TOKEN`. The app exchanges it for a
   short-lived access token automatically and keeps it in memory.

The archive root folder must already exist in Dropbox with the nine folders
above. Missing folders are reported as unavailable, never created automatically.

---

## Local development

```bash
npm install
cp .env.example .env.local     # fill in the six values
npm run dev                    # http://localhost:3000
```

Verification commands:

```bash
npm run lint        # ESLint, zero warnings
npm run typecheck   # tsc --noEmit
npm test            # 105 unit and boundary tests
npm run build       # production build
```

### End-to-end smoke test without real credentials

The suite includes a faithful in-memory Dropbox service
(`tests/fake-dropbox.mjs`). It speaks the real wire format — JSON RPC bodies,
`Dropbox-API-Arg` headers, `DropboxResponseError` payloads, pagination cursors,
upload sessions and autorename — so the official SDK and all boundary code run
unmodified.

```bash
npm run build

export FAMILY_ACCESS_PASSWORD=e2e-family-phrase-9271
export SESSION_SECRET=e2e-session-secret-0123456789abcdef0123456789
export DROPBOX_APP_KEY=test-key
export DROPBOX_APP_SECRET=test-secret
export DROPBOX_REFRESH_TOKEN=test-refresh
export ARKANA_BIRTH_DATE=2023-01-15
export PORT=3100

NODE_OPTIONS="--import ./tests/e2e/preload.mjs" npm run start
# in a second shell:
BASE_URL=http://127.0.0.1:3100 npm run test:e2e
```

This drives the real server over real HTTP: login, cookie flags, protected
routes, listing, temporary links, upload, memory create/edit, timeline, logout
and rate limiting.

---

## API

All archive routes require a valid session and return `401` otherwise.

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/health` | `GET` | Public. Availability, version, commit, Dropbox presence. `?deep=1` probes Dropbox. |
| `/api/auth/login` | `POST` | Exchange the family phrase for a session cookie. |
| `/api/auth/logout` | `POST` | Clear the session cookie. |
| `/api/auth/session` | `GET` | Whether the caller is signed in. |
| `/api/media` | `GET` | Media library, counts and folder health. |
| `/api/media/link` | `POST` | Mint temporary links for up to 40 approved paths. |
| `/api/media/item` | `GET` | One media file's path and a fresh link. |
| `/api/folders` | `GET` | List one of the nine archive folders. |
| `/api/upload` | `POST` | Stream a file into an approved media folder. |
| `/api/memories` | `GET`, `POST` | List or create memory records. |
| `/api/memories/:id` | `GET`, `PATCH` | Read or edit a record. `DELETE` is refused by design. |
| `/api/timeline` | `GET` | Chronology, ages and milestones. |

`/api/health` never returns a credential. It reports `configured`,
`authenticated` and `archiveRootReachable` as booleans, plus the names (not
values) of any missing Dropbox variables.

---

## Memory records

Each record is stored twice in Dropbox: a canonical `.json` file and a
human-readable `.md` companion, in the folder for its category. Both are portable
and can be read or edited outside this application.

```json
{
  "id": "mem_4f2a9c1b7d3e5a60",
  "title": "The first smile",
  "date": "2024-03-20",
  "dateApproximate": false,
  "dateUnknown": false,
  "category": "milestone",
  "narrative": "She smiled at the curtain moving in the afternoon light.",
  "mediaPaths": ["/ARKANA_CHILDHOOD_ARCHIVE/02_PHOTOGRAPHS/2024-05-02-first-smile.jpg"],
  "tags": ["smile", "afternoon"],
  "contributor": "Mama",
  "createdAt": "2024-03-21T08:12:00.000Z",
  "updatedAt": "2024-03-21T08:12:00.000Z",
  "milestone": { "stage": "First smile", "label": "Afternoon light" },
  "aiSuggestions": []
}
```

Rules the server enforces:

- A record must carry either a real `date` or `dateUnknown: true`. It cannot
  carry both, and a date cannot be both present and unknown.
- Dates must be real calendar dates (`2024-02-31` is rejected).
- `mediaPaths` must point directly inside an approved media folder.
- A record's category is fixed at creation, because it determines its folder.
- `aiSuggestions` is always written empty. Parent-written text and any future
  machine suggestion are separate fields by design.
- A PATCH may send only the fields that changed; it is merged with the stored
  record before validation, so an edit cannot silently erase a date.

Markdown records use YAML-style front matter and a `# Title` heading followed by
the narrative. `parseMemoryMarkdown` accepts hand-authored files that follow the
same shape.

---

## Timeline

The timeline is built only from documented dates.

- Entries are grouped by year and month, with an optional day-by-day view.
- Age at event is computed from `ARKANA_BIRTH_DATE` and the record date using
  calendar arithmetic with clamped month ends. If no birth date is configured,
  ages are omitted rather than guessed.
- Approximate dates and unknown dates are labelled, never smoothed over.
- Each entry links back to its evidence; selecting a photograph opens it in the
  gallery viewer.
- Milestone-category records are collected separately.
- Nothing is inferred from a photograph. The application never assigns an age,
  achievement or caption that a parent did not write.

---

## Uploads

- Destination is chosen from a fixed list of approved folders; the browser cannot
  supply a path.
- Filename, extension, folder and size are validated server-side. Bytes are
  sniffed for a small header and an obvious mismatch (for example PNG bytes sent
  to the video folder) is rejected.
- Files up to 8 MB use a single upload; larger files stream through a Dropbox
  upload session in 4 MB chunks. The request body is never written to local disk.
- Uploads use `add` + `autorename`, so an existing file is never overwritten. If
  Dropbox renames the incoming file, the new name is reported to the family.
- The gallery refreshes after a successful upload.

Limits: photographs 50 MB, video 500 MB, audio 200 MB.

---

## The AI boundary

This release contains **no AI integration**. No Gemini key is read, no caption is
generated, and no interpretation is stored.

`lib/ai.ts` exposes a deliberate seam: `isAiEnabled()` returns `false`, and
`suggestMemoryHighlights()` throws rather than fabricating text. When a future
release adds assistance, it must write into `aiSuggestions` — a separate field
from the parent-written `narrative` — and stay server-side.

---

## Deployment on Render

Create a **Web Service** from this repository:

| Setting | Value |
| --- | --- |
| Branch | `main` |
| Runtime | Node |
| Build command | `npm ci && npm run build` |
| Start command | `npm run start` |
| Health check path | `/api/health` |

Next.js reads `PORT` from the environment, so no port is hardcoded. No database,
no Vercel Blob, no Vercel deployment and no extra service is required.

Add the six required environment variables in Render's encrypted Environment
panel. `ARKANA_BIRTH_DATE` is optional.

After the first deploy, confirm:

```bash
curl -s https://<service>.onrender.com/api/health
curl -s -o /dev/null -w '%{http_code}\n' https://<service>.onrender.com/api/media   # 401
```

---

## Verification performed

At the time of writing, on this branch:

| Check | Result |
| --- | --- |
| `npm run lint` | pass, 0 errors, 0 warnings |
| `npm run typecheck` | pass |
| `npm test` | 8 files, 105 tests passed |
| `npm run build` | pass, 14 routes compiled |
| End-to-end smoke (real server, in-memory Dropbox) | 22/22 checks passed |

The end-to-end run verifies login, cookie flags, rejection of unauthenticated API
calls, gallery listing, temporary links, path-boundary rejection, upload,
memory create/edit, timeline age and evidence, logout and rate limiting.

**Not verified here:** a live connection to the family's real Dropbox account.
No Dropbox credentials exist in this environment. The Dropbox layer was exercised
against a protocol-faithful fake, not against dropbox.com.

---

## Known limitations

- **Single family phrase.** Anyone with the phrase has full access; there are no
  individual accounts or audit trail. This is intentional for a family archive.
- **In-memory rate limiting.** Counters reset when the service restarts, and are
  per instance. Render runs a single instance for this service.
- **No thumbnail pipeline.** The gallery displays original images through
  temporary links. Large photographs therefore download at full size, which is
  slower on mobile data. A future release could add Dropbox thumbnails.
- **Video previews** show the first available frame; there is no transcode.
- **Playback support** depends on the browser's codecs (for example HEIC and some
  MOV variants may not render in every browser; the original link always works).
- **No delete or rename** from the interface. Corrections happen in Dropbox.
- **Records are listed from five folders** in one pass per folder; very large
  collections will be slower on first load. Folder listings are cached briefly in
  process memory.
- **No search inside record bodies on the server.** Record search is client-side
  over the loaded set.
- **Birth date is configuration, not data.** It is supplied via
  `ARKANA_BIRTH_DATE` because the repository must not invent it.

---

## What this project deliberately does not include

No database. No Neon. No Firebase. No Vercel Blob. No second auth provider. No
replacement for Dropbox. No automatic folder creation. No destructive Dropbox
operations. No AI-generated captions. No secrets in source.
