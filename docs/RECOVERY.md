# AZADV2RAY database recovery

## Databases

- Production: `azadv2ray-db` (EU D1)
- Staging: `azadv2ray-staging-db` (EU D1)
- Both databases were verified as D1 `version=production`, which supports Time Travel.

## Automatic point-in-time recovery

Cloudflare D1 Time Travel is enabled automatically. It does not require a scheduled Worker or a separate paid add-on. The documented retention window is 7 days on Workers Free and 30 days on Workers Paid. Confirm the account plan before relying on the longer window.

Read-only inspection:

```bash
npx wrangler d1 time-travel info azadv2ray-db
npx wrangler d1 time-travel info azadv2ray-staging-db --env staging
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
npx wrangler d1 time-travel restore azadv2ray-db --bookmark=<APPROVED_BOOKMARK>

# Staging: execute only with explicit owner approval
npx wrangler d1 time-travel restore azadv2ray-staging-db --env staging --bookmark=<APPROVED_BOOKMARK>
```

7. Verify `PRAGMA integrity_check`, `PRAGMA foreign_key_check`, expected tables, owner and source records.
8. Verify application health and authentication before reopening writes.
9. If rollback is required, restore to the previous bookmark captured in step 4.

## SQL exports

A one-time SQL export of each database completed on 2026-12-29. Cloudflare returned time-limited signed download URLs. Those URLs were not committed to GitHub and are not a durable off-account backup. No import/restore test has been performed.

For long-term independent backups, configure an owner-approved R2 bucket and a scheduled export workflow only after reviewing retention, access control and any applicable costs. Do not store database dumps in the public GitHub repository.

## Safety rules

- Staging and production database IDs must never be interchanged.
- Do not use production data in staging without an approved data-handling plan.
- Do not run `DROP`, broad `DELETE`, or restore commands without a verified backup/recovery point.
- Do not commit API tokens, bootstrap secrets, signed URLs or SQL dumps.
