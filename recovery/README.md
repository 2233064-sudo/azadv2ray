# Worker recovery snapshot

Captured from Cloudflare Worker `azadv2ray-staging` on 2026-12-29.

- `worker.bundle.js` is the exact deployed bundled module extracted from the Worker's uploaded script.
- `schema.snapshot.sql` is a read-only schema snapshot from the attached staging D1 database.
- This is a recovery artifact, not a reproducible source project. The deployed Worker had no usable source map and the repository's main branch contained only README.md before this recovery work.
- Do not deploy this bundle or apply this schema to any database as part of routine development. First reconstruct and review the maintainable TypeScript source, then validate migrations against a separate disposable D1 database.
- No secrets, credentials, user records, proxy configurations, or database contents are included.
- Existing source records remain disabled; no source license was approved by this operation.
