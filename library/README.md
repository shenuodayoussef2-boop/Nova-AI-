# مكتبة يوفيا للأكواد والقوالب (Yovia code library)

قبل ما يوفيا يكتب أي كود أو صفحة أو موقع أو نظام، بيدوّر هنا الأول ويبني على أقرب حاجة حقيقية
بدل ما يخترع من الصفر. البحث بيحصل تلقائي على السيرفر (مش المستخدم اللي يطلب)، واسم الموقع
أو القالب لو المستخدم ذكره بيبقى مجرد تلميح إضافي.

## إيه اللي بيتخزن

كل صف = **قطعة** مش موقع كامل متزحف:

| النوع (`kind`) | مثال |
|---|---|
| `template` | صفحة كاملة (لوجين، مطعم، داشبورد، متجر…) |
| `pattern` | نمط موقع معروف (زي Airbnb / Stripe / واتساب) |
| `login` / `signup` | فورم تسجيل دخول أو إنشاء حساب |
| `hero` / `features` / `pricing` / `gallery` / `faq` / `contact` / `footer` / `nav` | أقسام صفحات |
| `style` / `script` | بلوك CSS أو JS جاهز |
| `site` | صفحة من موقع حقيقي (يوفيا نفسه) |

كل صف معاه: `title` + `title_ar`، `aliases` (أسماء بديلة عربي/إنجليزي — دي اللي بتخلي «زي اير بي ان بي» توصل)،
`tags`، `description`، `code` (مختصر)، `code_preview`، `summary` (ملخص هيكلي)، `source_url`، `license`، `author`، `batch`، `quality`.

## الجدول والبحث (Supabase)

- جدول `public.yovia_library` + `search_tsv` (tsvector) بيتحدث بـ trigger.
- `yovia_library_search(q, k)` — ترتيب = full-text + trigram على العنوان + مطابقة aliases + tags + جودة.
- `yovia_library_read(slug)` — الكود الكامل لعنصر واحد.
- `dedupe_key` unique — يمنع تكرار نفس القطعة من نفس المصدر.
- RLS: قراءة عامة بس، والكتابة بمفتاح الخدمة (السيرفر).

## إضافة دفعة جديدة

```bash
# 1) زوّد مصادر في library/sources.json (raw = روابط ملفات HTML، أو files = مجلد فيه meta.json)
# 2) شوف النتيجة من غير رفع
python3 library/index.py --sources library/sources.json --dry-run --limit 50
# 3) ارفع (upsert على slug — الرن التاني بيحدّث مش بيكرر)
SUPABASE_URL=... SUPABASE_SERVICE_KEY=... python3 library/index.py --push --via rest --batch b2
# أو عن طريق Management API
SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=... python3 library/index.py --push --via mgmt --batch b2
```

- `--resume` بيقرا `library/.state.json` ويتخطى اللي اترفع قبل كده.
- `--limit N` للتجربة، `--out file.json` لحفظ الصفوف قبل الرفع.
- المصادر المجانية المستخدمة حاليًا: Start Bootstrap (MIT)، HTML5 Boilerplate (MIT)، قوالب مكتوبة عندنا، وصفحات يوفيا نفسه.

## الحد الحقيقي للتخزين

الخطة المجانية في Supabase = **٥٠٠ ميجا** قاعدة بيانات.

- الصف المضغوط هنا ≈ **٣ كيلو بايت** بيانات + فهارس ≈ **٤.٥–٥ كيلو** إجمالًا للصف.
- يعني السقف العملي على المجاني **~٩٠–١٠٠ ألف صف** لو الكود اتقص عند ~١.٢ كيلو للقطعة (اللي بيعمله `CODE_CAP`).
- لو خزّنا كود كامل لكل قطعة (٥–١٠ كيلو)، السقف ينزل لـ **~٤٠ ألف**.
- لو عايز أكتر من كده: Supabase Pro بـ ٢٥ دولار/شهر (٨ جيجا) ≈ ١.٥ مليون صف، أو نسيب الميتاداتا في Supabase
  والكود نفسه على Cloudflare R2 (١٠ جيجا مجانًا) والصف يبقى فيه لينك بس.

## ربطه بيوفيا

- `api/_library.js` — البحث والقراءة وبناء بلوك السياق.
- `api/agent.js` — بيحقن نتائج البحث في رسالة النظام لأي طلب كود (`LIB.isCodeIntent`)،
  وبيعرّض أداتين `library_search` و `library_read`، والبناء على مرحلتين (`buildSiteTwoPhase`)
  بيبدأ من أقرب قالب حقيقي، وفي الآخر بيتأكد إن الصفحة كاملة (هيدر/أقسام/فوتر/سكريبت/متجاوبة)
  ولو ناقصة بيرجّع فاضي بدل ما يسلّم نص صفحة.
