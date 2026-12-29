# فهرست API مشاهده‌شده در Worker staging

این فهرست از رشته‌ها و route handlerهای موجود در bundle منتشرشده استخراج شده است. وجود route در کد به‌تنهایی اثبات نمی‌کند که درخواست HTTP زنده با موفقیت پاسخ می‌گیرد.

## عمومی
- `GET /api/v1/health`
- `GET /api/v1/sources`

## احراز هویت
- `POST /api/v1/admin/bootstrap`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/me`
- `POST /api/v1/auth/change-password`

## مدیریت
- `GET /api/v1/admin/overview`
- `GET /api/v1/admin/users`
- `POST /api/v1/admin/users`
- `POST /api/v1/admin/users/{id}/status`
- `GET /api/v1/admin/subscriptions`
- `POST /api/v1/admin/subscriptions`
- `POST /api/v1/admin/subscriptions/{id}/revoke`
- `GET /api/v1/admin/sources`
- `GET /api/v1/admin/sources/{id}/files`
- `POST /api/v1/admin/sources/{id}/license`
- `POST /api/v1/admin/sources/{id}/enable`
- `POST /api/v1/admin/sources/{id}/sync`
- `GET /api/v1/admin/configs`
- `GET /api/v1/admin/configs/{id}`
- `POST /api/v1/admin/configs/{id}/review`
- `GET /api/v1/admin/countries`
- `POST /api/v1/admin/countries/{code}`
- `GET /api/v1/admin/sync-history`

## ملاحظات
- برخی مسیرها دارای شناسه پویا هستند و در bundle با regular expression تعریف شده‌اند.
- در انتهای router یک fallback برای بعضی درخواست‌های `/api/v1/*` پاسخ 501 می‌دهد.
- متد، schema و status code هر endpoint باید در بازسازی TypeScript و تست integration مجدداً تثبیت شود.
- هیچ token یا داده محرمانه‌ای در این فهرست درج نشده است.
