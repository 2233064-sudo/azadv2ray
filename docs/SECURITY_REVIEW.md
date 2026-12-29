# بازبینی امنیتی AZADV2RAY

تاریخ: 2026-12-29  
هدف: تحلیل ایستای bundle بازیابی‌شده و آزمون‌های محلی CI. این سند گواهی امنیت یا penetration test نیست.

## کنترل‌های مشاهده‌شده در bundle

- کوکی نشست با نام Host-only، ویژگی‌های `HttpOnly`، `Secure`، `SameSite=Strict` و `Path=/` تنظیم می‌شود.
- نشست‌ها با 32 بایت تصادفی ساخته و فقط SHA-256 توکن در D1 ذخیره می‌شود؛ طول عمر نشست 12 ساعت است.
- رمز عبور با PBKDF2-HMAC-SHA-256 و 310,000 دور مشتق می‌شود؛ حداقل طول رمز 12 نویسه است.
- ورود ناموفق با کلید مشتق‌شده از IP و ایمیل محدود می‌شود: پس از 5 تلاش ناموفق در پنجره 15 دقیقه‌ای، مسدودسازی 15 دقیقه‌ای اعمال می‌شود.
- بررسی Origin برای POSTهای دارای کوکی نشست وجود دارد؛ smoke test محلی، POST دارای کوکی ساختگی و بدون Origin را با 403 رد کرد.
- APIهای مدیریتی بدون نشست معتبر 401 می‌دهند؛ smoke test محلی این رفتار را تأیید کرد.
- bootstrap مالک بدون Secret پیکربندی‌شده 401 می‌دهد؛ smoke test محلی این رفتار fail-closed را تأیید کرد.
- بدنه JSON محدود است؛ مقدار پیش‌فرض 8192 بایت و برخی routeها محدودیت کوچک‌تری دارند.
- دریافت فایل upstream با سقف 1MB و خواندن stream محدود انجام می‌شود؛ redirect رد می‌شود و host دانلود باید raw.githubusercontent.com باشد.
- منابع باید هم enabled باشند و هم license_status=approved؛ تأیید مجوز با evidence ثبت می‌شود و پس از تأیید، منبع همچنان غیرفعال می‌ماند.
- پاسخ JSON و subscription با cache-control مناسب no-store/private و nosniff/no-referrer ارسال می‌شوند.
- در HTML بازیابی‌شده، الگوهای innerHTML، insertAdjacentHTML، outerHTML، document.write، eval و new Function یافت نشدند؛ رندر داده‌های پنل عمدتاً با createElement و textContent انجام می‌شود.

## موارد باز برای سخت‌سازی پیش از Production

1. **CSP:** سیاست HTML از `default-src 'none'` و `frame-ancestors 'none'` استفاده می‌کند، اما برای script و style هنوز `'unsafe-inline'` مجاز است. پیش از Production به nonce یا hash ثابت برای script و راهکار امن CSS منتقل شود و در مرورگر واقعی تست شود.
2. **Bootstrap:** endpoint bootstrap به Secret حداقل 32 نویسه و خالی بودن جدول users وابسته است، اما در bundle بررسی‌شده محدودکننده تلاش مستقل برای bootstrap مشاهده نشد. پیش از فعال‌سازی، rate limit، token یک‌بارمصرف/کوتاه‌عمر و ثبت رویدادهای شکست باید اضافه و تست شود. تا آن زمان Secret تنظیم نشود.
3. **مجوز upstream:** فیلد evidence صرفاً متن ورودی مالک است و اعتبار حقوقی آن خودکار بررسی نمی‌شود. فقط سند مجوز رسمی یا اجازه کتبی قابل اتکا باید پذیرفته شود.
4. **Scheduled sync:** handler فعلی خالی است و Cron Trigger ثبت نشده. پیاده‌سازی آینده باید فقط منابع enabled + approved را پردازش کند، از هم‌پوشانی اجرا جلوگیری کند و خطاها را ثبت کند.
5. **تست مرورگر و نفوذ:** تست‌های CI محلی‌اند. آزمون مرورگر زنده، تست نشست کامل، brute-force، XSS/CSRF جامع، SSRF، abuse/rate-limit و penetration test مستقل باقی است.
6. **زنجیره GitHub Actions:** Actionهای checkout و setup-node اکنون به commit SHA تأییدشده pin شده‌اند (checkout v7.0.1 و setup-node v7.2.0)؛ Dependabot برای بررسی به‌روزرسانی‌های هفتگی فعال است.

## نتیجه

کنترل‌های پایه مهم در bundle دیده شده و آزمون‌های محلی احراز هویت/Origin موفق‌اند؛ با این حال، موارد باز بالا مانع اعلام آمادگی Production هستند. هیچ تغییری در Worker زنده یا D1 ابری برای این بازبینی اعمال نشده است.

## وضعیت دسترسی staging

Cloudflare API گزارش کرد workers.dev برای Worker موجود `azadv2ray-staging` فعال است و subdomain حساب `tir140412` است؛ در نتیجه آدرس بالقوه آن `https://azadv2ray-staging.tir140412.workers.dev` است. درخواست HTTP از محیط ممیزی به علت محدودیت DNS/دسترسی انجام نشد و پاسخ زنده تأیید نشده است. فعال بودن workers.dev از نظر تنظیمات Cloudflare تأیید شد، نه از نظر دسترس‌پذیری HTTP. پیش از بهره‌برداری، سیاست دسترسی مسیرهای مدیریتی و endpointهای عمومی جداگانه بررسی شود.

## دسترسی شبکه‌ای Staging

Worker زنده staging روی subdomain عمومی حساب Cloudflare فعال است؛ previewها غیرفعال‌اند. این موضوع به معنی public بودن APIهای مدیریتی نیست، اما سطح دسترسی شبکه‌ای را باز می‌گذارد و باید با تست مرورگر و کنترل احراز هویت کامل بررسی شود. غیرفعال‌سازی workers.dev در محیط زنده انجام نشد تا بدون تأیید مالک سرویس فعلی از دسترس خارج نشود.
