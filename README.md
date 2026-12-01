# PlayerHaat Admin

Internal Super Admin dashboard (React + TypeScript + Tailwind v4 + TanStack Query). Separate from the public site; talks only to `/api/v1/admin/*`.

## Run

```bash
pnpm install
cp .env.example .env.development.local     # optional in dev
pnpm dev                 # http://localhost:5174  (proxies /api -> http://localhost:4000)
pnpm test                # unit tests
pnpm build               # type-check + production bundle
```

## What it covers

Dashboard, users (suspend/ban/delete, credits, role), player profiles, recruiters, verifications (recruiter + player stats),
manual payments (approve/reject bKash/Nagad/Rocket top-ups), requests & events, reports, sports/positions, locations,
feature flags & pricing, announcements, audit log, and your own account (password, sessions, backup codes).
Every action is gated by `lib/permissions.ts` and written to the audit log by the API.

## Sign-in and 2FA

Password, then an authenticator code (TOTP). The first sign-in shows a QR/secret and one-time backup codes. The API does this
itself (`/admin/auth/*`): short-lived challenge token, httpOnly refresh cookie, single-use rotating refresh tokens.
2FA is required in production (`ADMIN_REQUIRE_2FA`, forced on there); set `ADMIN_TOTP_KEY` (32+ random chars) to encrypt secrets.
A locked-out admin can have their 2FA reset directly in the database (`totpSecret`, `totpEnabledAt`, `totpBackupHashes` -> null).

## Deploying

Build with `pnpm build` and serve `dist/` over HTTPS. Configure the host to serve
`index.html` for direct visits to dashboard routes. The default API path is `/api/v1`.
Proxy that path to the API, or set `VITE_API_URL` to its public HTTPS URL at build time.
For a separate API origin, keep the admin and API on the same site for the refresh cookie
and add the admin origin to the API's `CORS_ORIGINS`. For the same-origin VPS setup, use
[`deploy/nginx/playerhaat-admin.conf`](deploy/nginx/playerhaat-admin.conf) and run `nginx -t` before reloading.

## Security notes

- Access token: memory only. Refresh: httpOnly cookie. Idle sign-out after 15 min.
- `<meta name="robots" content="noindex">` and `robots.txt` disallow-all (add an `X-Robots-Tag: noindex` response header at the host in Phase 5).
- Permissions are checked per action in `src/lib/permissions.ts`.
