# فهرست منابع و ممیزی ساختار

آخرین بررسی مخازن: 2026-12-29
روش بررسی: GitHub REST repository metadata و recursive tree روی شاخه `main`. هر سه tree کامل و `truncated=false` بودند. فقط فهرست مسیرها و README/License بررسی شد؛ فایل‌های اجرایی منبع اجرا نشده‌اند و محتوای کانفیگ‌ها دریافت/بازنشر نشده است.

## وضعیت مجوز

| منبع | نشانی | شواهد مجوز | تصمیم فعلی |
|---|---|---|---|
| ZEUS | https://github.com/panel-zeus/Z-E-U-S | LICENSE اختصاصی: استفاده شخصی غیرتجاری مجاز؛ تغییر، اثر مشتق و بازنشر بدون اجازه کتبی ممنوع | `restricted` و غیرفعال |
| Proxy Atlas | https://github.com/aradava/proxy-atlas | فایل LICENSE/COPYING/NOTICE در ریشه پیدا نشد؛ README می‌گوید داده عمومی از منابع مختلف گردآوری می‌شود، اما مجوز تجمیع/بازنشر هر فید روشن نیست | `unknown` و غیرفعال |
| AzadNet Clash | https://github.com/AzadNetCH/Clash | فایل LICENSE/COPYING/NOTICE در ریشه پیدا نشد؛ README لینک‌های Subscription را معرفی می‌کند اما مجوز بازنشر صریح ارائه نمی‌کند | `unknown` و غیرفعال |
| shahryar.nahavandi | منبع/مخزن دقیق تأیید نشد | نامشخص | وارد نشده |

اعلام کاربر مبنی بر اجازه صاحب ZEUS به‌تنهایی جایگزین سند اجازه کتبی قابل نگهداری در ممیزی نیست. تا زمان ثبت مدرک در پنل مالک، منبع ZEUS فعال نخواهد شد. مجوز یک مخزن، حقوق ثالثِ داده‌های تجمیع‌شده آن را خودکار منتقل نمی‌کند.

## آمار ساختار مخازن

### ZEUS: `panel-zeus/Z-E-U-S`
- 288 فایل در tree کامل.
- 256 فایل TXT، 4 فایل Markdown، 1 فایل JavaScript، 1 فایل shell، 3 فایل HTML و تصاویر.
- 166 فایل کشور در `proxy/*.txt` و 77 فایل در `proxy_vip/*.txt`.
- مسیرهای مهم: `Source.js`, `ips.txt`, `ip6.txt`, `dom.txt`, `vip-list`, `relay.txt`, `zeus-relay.sh`, `proxy/`, `proxy_vip/`.
- `Source.js` و `zeus-relay.sh` کد اجرایی‌اند و هرگز به‌عنوان داده کانفیگ اجرا یا وارد Worker نمی‌شوند.
- فایل‌های TXT تنها پس از ثبت اجازه کتبی و فعال‌سازی صریح قابل دریافت خواهند بود.

### Proxy Atlas: `aradava/proxy-atlas`
- 968 فایل در tree کامل: 956 TXT، 3 JSON، 1 YAML، 1 MJS، 1 TOML، 2 Python، 2 Markdown، 1 فایل `.gitignore` و asset.
- 205 کد کشور در `results/countries/{CC}/`.
- خروجی‌های هر کشور شامل `all.txt`, `http.txt`, `https.txt`, `socks4.txt`, `socks5.txt`.
- مسیرهای مهم: `sources.json`, `results/manifest.json`, `results/all.txt`, `results/proxies.json`, `results/countries/`, `results/protocols/`.
- README تصریح می‌کند فهرست‌ها بدون تست اتصال منتشر می‌شوند؛ بنابراین داده‌ها فقط candidate هستند و سالم بودن هیچ نودی را ثابت نمی‌کنند.
- فایل‌های `.py`, `.mjs` و workflowها در هیچ مرحله‌ای اجرا نمی‌شوند.

### AzadNet Clash: `AzadNetCH/Clash`
- 6 فایل در tree کامل: `AzadNet.json`, سه فایل TXT و دو README.
- فایل‌های داده: `AzadNet.txt`, `AzadNet_hy.txt`, `AzadNet_iOS.txt`, `AzadNet.json`.
- README نشانی‌های خام و جایگزین را معرفی و چند نشانی قدیمی را منسوخ اعلام می‌کند؛ هیچ‌کدام بدون بررسی مجوز فعال نمی‌شوند.

## سیاست کشف و دریافت

- فقط repositoryهای allowlist شده پذیرفته می‌شوند.
- tree ناقص، branch نامعتبر، URL خارج از `raw.githubusercontent.com`، redirect، فایل بزرگ‌تر از 1 MB و بیش از 50 فایل در هر sync رد/محدود می‌شوند.
- مجموع کشف هر sync حداکثر 400 URI است.
- فقط فایل‌های متنی با پسوندهای مجاز پردازش می‌شوند؛ کد اجرایی و فایل‌های binary اجرا نمی‌شوند.
- منبع باید هم `enabled=1` و هم `license_status='approved'` داشته باشد.
- فعال‌سازی نیازمند ثبت مدرک توسط owner و اقدام جداگانه است.
- هیچ‌کدام از سه منبع در حال حاضر مجاز به sync نیستند.
