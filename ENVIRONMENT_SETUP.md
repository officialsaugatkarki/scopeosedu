# ScopeOS — Environment Setup

## Required Environment Variables (`.env.local`)

| Variable | Scope | Required | Description |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public / Server | Yes | Supabase project URL (`https://<project-ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public / Server | Yes* | Supabase anon/publishable key (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY` are also accepted) |
| `SUPABASE_URL` | Server-only | Yes | Supabase project URL for server admin calls |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only | Required for admin user invitations & unauth login-failure audit logs | Supabase secret service-role key (never prefix with `NEXT_PUBLIC_`) |

## Optional Storage & Security Integrations

| Variable | Scope | Default | Description |
| --- | --- | --- | --- |
| `SCOPEOS_STORAGE_PROVIDER` | Server-only | `supabase` | `supabase`, `cloudflare_r2`, or `cloudflare_stream` |
| `R2_ACCOUNT_ID` | Server-only | — | Cloudflare R2 account ID (when using R2) |
| `R2_ACCESS_KEY_ID` | Server-only | — | Cloudflare R2 S3 access key |
| `R2_SECRET_ACCESS_KEY` | Server-only | — | Cloudflare R2 S3 secret key |
| `R2_BUCKET` | Server-only | — | Private Cloudflare R2 bucket name |
| `CF_STREAM_ACCOUNT_ID` | Server-only | — | Cloudflare Stream account ID for practical video uploads |
| `CF_STREAM_API_TOKEN` | Server-only | — | Cloudflare Stream API token |
| `MALWARE_SCANNER_WEBHOOK_URL` | Server-only | — | Optional external AV/ClamAV HTTP webhook for uploaded file scanning |

## Optional ScopeOS Live (WebRTC Video Classroom)

| Variable | Scope | Default | Description |
| --- | --- | --- | --- |
| `LIVEKIT_URL` | Server-only | — | LiveKit server WebSocket URL (when using LiveKit) |
| `LIVEKIT_API_KEY` | Server-only | — | LiveKit API key |
| `LIVEKIT_API_SECRET` | Server-only | — | LiveKit API secret (never expose to client bundles) |
| `JITSI_DOMAIN` | Server-only | — | Self-hosted or managed Jitsi domain (when using Jitsi) |
| `JITSI_APP_ID` | Server-only | — | Jitsi JWT app identifier |
| `JITSI_APP_SECRET` | Server-only | — | Jitsi JWT signing secret (`JITSI_JWT_SECRET` also accepted as fallback) |
| `SCOPEOS_PRIVATE_BUCKET` | Server-only | `yetaos-private` | Optional private storage bucket override for new deployments |

## Local Development Steps

1. Copy `.env.example` to `.env.local` and supply your Supabase URL and keys.
2. Push or run all SQL migrations in `supabase/migrations/` in chronological order (through `202612200004_security_hardening_guards.sql`) against your Supabase PostgreSQL instance.
3. Ensure the initial Super Admin account exists in Supabase Auth and has an active row in `institution_memberships` with `role = 'super_admin'`.
4. Run `npm install` (or `pnpm install`) and `npm run dev`, then visit `http://localhost:3000`.
