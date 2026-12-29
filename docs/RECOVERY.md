# AZADV2RAY database recovery

## Databases

- Production: `azadv2ray-db` (EU D1)
- Staging: `azadv2ray-staging-db` (EU D1)
- Both databases were verified as D1 `version=production`, which supports Time Travel.

## Automatic point-in-time recovery

Cloudflare D1 Time Travel is enabled automatically. It does not require a scheduled Worker or a separate paid add-on. The documented retention window is 7 days on Workers Free and 30 days on Workers Paid. Confirm the account plan before relying on the longer window.

Read-only inspection:

```bash
npx wrangler d1 time-travel info azadv2ray-db --config=/secure/azadv2ray-backup.wrangler.toml
npx wrangler d1 time-travel info azadv2ray-staging-db --config=/secure/azadv2ray-backup.wrangler.toml
```

## Restore procedure (destructive)

A restore overwrites the selected database in place and cancels in-flight queries. Never run a restore against production as a routine test.

1. Stop deployments and administrative writes.
2. Confirm the target database name and environment with the project owner.
3. Retrieve the bookmark for the required recovery time using `wrangler d1 time-travel info`.
4. Save the current bookmark shown by the command. It is needed to undo the restore.
5. Obtain explicit owner approval for the exact target database and recovery point.
6. Restore only the approved database:

```bash
# Production: execute only with explicit owner approval
npx wrangler d1 time-travel restore azadv2ray-db --bookmark=<APPROVED_BOOKMARK> --config=/secure/azadv2ray-backup.wrangler.toml

# Staging: execute only with explicit owner approval
npx wrangler d1 time-travel restore azadv2ray-staging-db --bookmark=<APPROVED_BOOKMARK> --config=/secure/azadv2ray-backup.wrangler.toml
```

7. Verify `PRAGMA integrity_check`, `PRAGMA foreign_key_check`, expected tables, owner and source records.
8. Verify application health and authentication before reopening writes.
9. If rollback is required, restore to the previous bookmark captured in step 4.

## پیکربندی خصوصی Wrangler برای عملیات D1

فایل /secure/azadv2ray-backup.wrangler.toml باید خارج از Git باشد و فقط UUIDهای تأییدشده را در خود داشته باشد. نمونه با مقادیر جایگزین:

name = "azadv2ray-backup"
compatibility_date = "2026-12-29"
[[d1_databases]]
binding = "DB_STAGE"
database_name = "azadv2ray-staging-db"
database_id = "<VERIFIED_STAGING_D1_UUID>"
[[d1_databases]]
binding = "DB_PROD"
database_name = "azadv2ray-db"
database_id = "<VERIFIED_PRODUCTION_D1_UUID>"

این config را در مخزن commit نکنید. فایل wrangler.toml شاخه ممیزی عمداً به D1 محلی placeholder متصل است و برای دسترسی remote به production استفاده نمی‌شود.

## SQL exports

A one-time SQL export of each database completed on 2026-12-29. Cloudflare returned time-limited signed download URLs. Those URLs were not committed to GitHub and are not a durable off-account backup. No import/restore test has been performed.

For long-term independent backups, configure an owner-approved R2 bucket and a scheduled export workflow only after reviewing retention, access control and any applicable costs. Do not store database dumps in the public GitHub repository.

## Safety rules

- Staging and production database IDs must never be interchanged.
- Do not use production data in staging without an approved data-handling plan.
- Do not run `DROP`, broad `DELETE`, or restore commands without a verified backup/recovery point.
- Do not commit API tokens, bootstrap secrets, signed URLs or SQL dumps.

## Export و restore drill مستقل

برای export کامل SQL از دستور زیر استفاده کنید. config خصوصی باید هر دو D1 واقعی را با نام و UUID تأییدشده تعریف کند و خارج از مخزن نگهداری شود:

umask 077
mkdir -p ./private-backups
npx wrangler d1 export azadv2ray-staging-db --remote --output=./private-backups/azadv2ray-staging.sql --config=/secure/azadv2ray-backup.wrangler.toml
sha256sum ./private-backups/azadv2ray-staging.sql

برای production نام دیتابیس را فقط پس از تأیید مالک تغییر دهید. فایل SQL را به GitHub یا فضای عمومی commit نکنید. Restore را ابتدا فقط روی یک D1 تازه و مستقل تمرین کنید. هرگونه restore درجا روی staging یا production مخرب است و نیاز به backup تازه و تأیید صریح مالک دارد.

**پیکربندی پیش‌فرض مخزن عمداً دیگر به D1 production متصل نیست.** برای عملیات backup/recovery از config خصوصی جداگانه استفاده کنید؛ wrangler.toml عادی این شاخه برای دسترسی remote به production طراحی نشده است.