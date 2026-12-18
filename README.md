# Arkana — The Childhood Archive

A private, mobile-first family interface for the Arkana Childhood Archive. Dropbox is the permanent source of truth; this application is a replaceable viewing and contribution layer.

## Principles

- Original media and memory records live in Dropbox, not an application database.
- One shared family access phrase protects the interface. There are no user accounts or database-backed auth.
- Dropbox credentials and session secrets are server-side only.
- Gemini is optional and must never invent memories or silently alter family records.
- AI-generated suggestions require a parent to review and approve them.
- The archive must remain usable if this application or its AI integration disappears.

## Stack

- Next.js App Router
- Dropbox API using the official Dropbox JavaScript SDK
- Signed, HTTP-only family session cookie
- Vercel hosting

## Required environment variables

- `FAMILY_ACCESS_PASSWORD`: long, unique family access phrase.
- `SESSION_SECRET`: cryptographically random secret, at least 32 characters.
- `DROPBOX_APP_KEY`, `DROPBOX_APP_SECRET`, `DROPBOX_REFRESH_TOKEN`: Dropbox app credentials with least-privilege access to the archive.
- `DROPBOX_ARCHIVE_ROOT`: defaults to `/ARKANA_CHILDHOOD_ARCHIVE`.

Do not commit secrets or expose Dropbox tokens to browser code.

## Current milestone

The initial foundation provides the family gate and a read-only gallery API for image, video and audio folders. It requests temporary image viewing links from Dropbox; original files remain untouched.

Uploads, metadata editing, date-based timeline, memory records, video playback, and Gemini assistance are subsequent milestones. Do not treat the current gallery as a complete preservation or backup system.

## Local development

```bash
npm install
cp .env.example .env.local
npm run dev
```

The app can render its family gate without Dropbox credentials. The gallery reports a connection status until Dropbox credentials are configured.

## Security notes

- Configure a Dropbox app with only the scopes required for this archive.
- Use a refresh token on the server; never place it in a `NEXT_PUBLIC_*` variable.
- Set secrets in Vercel's encrypted environment settings.
- Use a unique high-entropy session secret.
- Rotate the shared family phrase if it is disclosed.
- Shared access intentionally does not provide individual parent attribution.
