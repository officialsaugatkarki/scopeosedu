# ScopeOS — Backup and Recovery Strategy

## 1. Scope of Institutional Backups

ScopeOS persists critical state across two independent storage tiers:
1. **Supabase PostgreSQL Database**: Institutional records, student dossiers, financial ledgers, grades, audit logs, and file metadata (`file_attachments`).
2. **Private Object Storage** (`yetaos-private` bucket / Cloudflare R2 / Cloudflare Stream): Student photos, assignment documents, practical videos, expense bills, and notices.

> **Important**: Backing up PostgreSQL alone does **not** back up uploaded files in object storage. Both tiers must be backed up and restored together to maintain referential integrity with `file_attachments`.

## 2. Database Backup Policy

- **Automated Daily Backups & PITR**: Enable Supabase automated daily backups and Point-in-Time Recovery (PITR) on the production Supabase project so any accidental data corruption can be rolled back to the exact second.
- **Independent Off-Site Logical Dumps**: Schedule a daily automated `pg_dump` job (via secure CI runner or dedicated institutional backup host) encrypted with GPG/age and stored in separate off-site object storage (e.g., encrypted S3/R2 bucket in a separate account):
  ```bash
  pg_dump "$SUPABASE_DB_URL" --format=custom --no-owner --no-acl -f "yetaos-hcc-$(date +%F).dump"
  ```
- **Retention**: Keep 30 daily backups, 12 monthly backups, and 7-year annual archives for financial & academic compliance.

## 3. Object Storage Backup Policy

- Replicate the private storage bucket (`yetaos-private` or Cloudflare R2 bucket) daily to a secondary read-only backup bucket with versioning enabled and Object Lock / immutability where supported.
- Never make backup buckets public.

## 4. Recovery & Restoration Procedure

1. **Incident Containment**: Disable incoming traffic or activate maintenance mode; inspect `audit_logs` to identify the timestamp before corruption/incident.
2. **Database Restore**:
   - Use Supabase PITR to restore to target timestamp, OR restore logical dump into a staging Postgres instance first:
     ```bash
     pg_restore --dbname="$STAGING_DB_URL" --clean --if-exists yetaos-hcc-YYYY-MM-DD.dump
     ```
3. **Storage Sync**: Sync replicated objects from the backup bucket back into `yetaos-private` so all `file_attachments.storage_key` references resolve cleanly.
4. **Verification**:
   - Run `SELECT count(*) FROM public.students;`, `SELECT sum(total_debit_paisa - total_credit_paisa) FROM public.accounting_vouchers WHERE status = 'posted';` (must equal `0`), and verify sample signed file downloads via `/api/files/[id]/download`.

## 5. Scheduled Restoration Drills

- Perform a quarterly restoration test to a staging environment and verify:
  - All migrations and RLS policies are intact.
  - Balanced double-entry accounting totals match production snapshots.
  - Private files referenced in `file_attachments` download successfully with signed URLs.
