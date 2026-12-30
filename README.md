# AZADV2RAY

**AZAD V2RAY | Advanced Proxy & Configuration Management System**

سامانه مدیریت منابع و کانفیگ‌های V2Ray با Cloudflare Workers و D1، پنل فارسی RTL و Subscription مبتنی بر توکن.

## وضعیت

سورس ماژولار در شاخه develop/foundation نگهداری می‌شود. اصلاحات امنیتی در شاخه مستقل audit/foundation-review-2026-12-29 در حال اعتبارسنجی است؛ main دست‌نخورده مانده و هیچ انتشار جدیدی انجام نشده است.

این پروژه هنوز آماده بهره‌برداری نهایی نیست. توسعه در شاخه `develop/foundation` انجام می‌شود و `main` تا پایان آزمون‌ها دست‌نخورده می‌ماند. نسخه جدید Worker هنوز روی staging منتشر نشده است.

گزارش دقیق: [وضعیت پیاده‌سازی](docs/IMPLEMENTATION_STATUS.md)

## قابلیت‌های فعلی شاخه توسعه

- ورود مدیر، bootstrap یک‌باره، نشست امن و تغییر رمز.
- مدیریت منابع با ثبت مدرک مجوز و فعال‌سازی جداگانه.
- کشف فایل‌های داده GitHub از allowlist و پردازش محدودشده.
- parser ساختاری VLESS، Trojan، VMess، Shadowsocks، SOCKS و HTTP(S).
- صف بررسی کانفیگ‌ها؛ parse موفق به معنی اتصال سالم نیست.
- داشبورد منابع، کاربران، کشورها و Subscription.
- صدور و لغو Subscription با ذخیره hash توکن.
- CI شامل TypeScript، Vitest و Wrangler dry-run.

## راه‌اندازی توسعه

نیازمند Node.js 22 و npm:

```bash
npm install
npm run typecheck
npm test
npm run build
```

برای اجرای محلی با محیط staging:

```bash
npx wrangler dev --env staging
```

برای اجرای واقعی bootstrap، Secret با نام `ADMIN_BOOTSTRAP_TOKEN` باید در Cloudflare Worker Secrets تنظیم شود. مقدار آن را در GitHub، فایل پیکربندی یا کد قرار ندهید. پس از تنظیم Secret، در اولین ورود از فرم «راه‌اندازی مدیر اصلی» استفاده کنید. این فرآیند فقط یک بار باز است.

## APIهای مدیریتی

همه مسیرهای زیر به نشست مدیر فعال نیاز دارند، مگر bootstrap و مسیر عمومی Subscription:

- `POST /api/v1/admin/bootstrap` ایجاد یک مدیر اصلی یک‌باره با Secret
- `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout`
- `POST /api/v1/auth/change-password`
- `GET /api/v1/admin/overview`
- `GET /api/v1/admin/sources`
- `POST /api/v1/admin/sources/:id/license`
- `POST /api/v1/admin/sources/:id/enable`
- `POST /api/v1/admin/sources/:id/sync`
- `GET /api/v1/admin/users`, `POST /api/v1/admin/users`
- `POST /api/v1/admin/users/:id/status`
- `GET /api/v1/admin/countries`, `POST /api/v1/admin/countries/:code/enable`
- `GET /api/v1/admin/configs?status=review`
- `GET /api/v1/admin/subscriptions`, `POST /api/v1/admin/subscriptions`
- `POST /api/v1/admin/subscriptions/:id/revoke`
- `GET /sub/:token` دریافت اشتراک فعال

## اصول امنیت و انتشار

- داده‌های منبع غیرقابل اعتمادند و هیچ فایل منبعی اجرا نمی‌شود.
- مخازن فاقد مجوز تأییدشده خاموش می‌مانند.
- همگام‌سازی فقط دستی و از مسیر مدیر احراز هویت‌شده است؛ Cron غیرفعال است.
- کانفیگ‌ها با وضعیت `review` ذخیره می‌شوند؛ هیچ کانفیگی صرفاً به‌خاطر parse شدن سالم اعلام نمی‌شود.
- Subscription فقط کانفیگ‌های `healthy` و کشور فعال را ارائه می‌کند.
- Secretها فقط از Cloudflare Secrets تأمین می‌شوند.
- سرویس پولی بدون تأیید صریح فعال نخواهد شد.
- انتشار production فقط پس از موفقیت آزمون‌های staging و بررسی مجوزها انجام می‌شود.

## مستندات

- [معماری](docs/ARCHITECTURE.md)
- [راهنمای راه‌اندازی مدیر (فارسی)](docs/SETUP_FA.md)
- [پشتیبان‌گیری و بازیابی D1](docs/RECOVERY.md)
- [فهرست منابع](docs/SOURCE_INVENTORY.md)
- [مجوزها](docs/LICENSING.md)
- [امنیت](SECURITY.md)
- [راهنمای تحویل فنی فارسی](docs/HANDOVER_FA.md)
- [وضعیت پیاده‌سازی](docs/IMPLEMENTATION_STATUS.md)
- [بازبینی امنیتی](docs/SECURITY_REVIEW.md)
- [چک‌لیست تحویل](docs/DELIVERY_CHECKLIST.md)

## License

کد اختصاصی AZADV2RAY تا تعیین مجوز نهایی، All Rights Reserved است. مجوز هر منبع ثالث جداگانه بررسی می‌شود.
