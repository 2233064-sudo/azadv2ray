# Parser test reference

## Scope

`recovery/parser-reference.mjs` is an isolated, test-only reconstruction of the parser and URI extraction functions observed in the deployed Worker bundle on 2026-12-29. The bundle labels these original module areas as `src/security/password.ts`, `src/modules/config-engine/extract.ts` and related config-source modules. The original TypeScript files and a usable source map were not recovered.

This file is not the authoritative application source, is not imported by the Worker entry point, and must not be used as a replacement for the deployed parser without a deliberate source restoration and parity review.

## Test coverage

The Node test suite covers:
- VLESS and Trojan URI parsing.
- VMess base64url JSON payload parsing.
- Shadowsocks SIP002 and legacy base64 forms.
- SOCKS, HTTP and HTTPS URI protocols.
- Unsupported schemes, missing credentials, missing ports, and invalid port ranges.
- Extraction deduplication, punctuation trimming, result limits and the 1 MB input limit.

Fixtures use reserved example domains and synthetic credentials only. No real proxy credentials or source data are included.

## Required next step

Recover the original TypeScript repository or reconstruct the full application modules with explicit review. Then compare parser behavior against this isolated reference and expand tests for IPv6, percent-encoded credentials, malformed encodings, YAML/JSON source formats, and adversarial input before any runtime integration.

## Source discovery reference

`recovery/source-reference.mjs` و `tests/source-discovery.test.mjs` بخش‌های خالص allowlist، پسوندهای مجاز، استخراج country code از مسیر و اولویت‌بندی فایل‌ها را از bundle بازسازی می‌کنند. پنج تست دیگر به CI افزوده شده‌اند. این ماژول نیز test-only است و به Worker متصل نیست.