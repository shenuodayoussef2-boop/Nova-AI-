#!/usr/bin/env python3
"""
Yovia library indexer — بيملا مكتبة الأكواد والقوالب بتاعة يوفيا على دفعات.

الفكرة (طلب يوسف، ٢٨ ديسمبر): يوفيا قبل ما تكتب أي كود أو صفحة أو نظام تدوّر في مكتبة
فيها مواقع وقوالب وأكواد حقيقية، بدل ما تخترع من الصفر. المكتبة بتكبر على دفعات من
مصادر مجانية (ريبوهات مفتوحة المصدر، صفحات يوفيا نفسها، وقوالب مكتوبة عندنا).

كل صف = قطعة صغيرة (section / component / style / template / pattern) مش موقع كامل متزحف،
ومعاه رابط المصدر والترخيص. الصفوف مضغوطة عشان تتحمل ١٠٠ ألف صف على الخطة المجانية.

الاستخدام:
  python3 library/index.py --sources library/sources.json --dry-run
  python3 library/index.py --sources library/sources.json --push --via mgmt
  python3 library/index.py --sources library/sources.json --push --via rest --batch b2

مفاتيح تشغيلية:
  --resume       يقرا library/.state.json ويتخطى اللي اترفع قبل كده
  --limit N      يقف عند N صف (للتجربة)
  --out FILE     يحفظ الصفوف JSON للمراجعة قبل الرفع
  --force        يتجاهل الـ state ويعيد رفع كل حاجة (الـ upsert آمن)

متغيرات البيئة:
  SUPABASE_URL + SUPABASE_SERVICE_KEY         لـ --via rest
  SUPABASE_ACCESS_TOKEN + SUPABASE_PROJECT_REF لـ --via mgmt (Management API)
"""
import argparse
import concurrent.futures
import glob as globmod
import hashlib
import json
import os
import re
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
STATE_PATH = os.path.join(HERE, ".state.json")

# حد حجم الكود لكل نوع — ده اللي بيخلي ١٠٠ ألف صف تدخل في مساحة معقولة
# الصفوف المسحوبة آليًا بتتحفظ مختصرة (ملخص + أول جزء من الكود + رابط المصدر)،
# عشان ١٠٠ ألف صف تدخل في الخطة المجانية. القوالب المكتوبة عندنا بس بتاخد الكود كامل.
CODE_CAP = {
    "template": 3000,
    "pattern": 3000,
    "site": 3000,
    "style": 1800,
    "script": 1500,
    "nav": 1200,
    "footer": 900,
    "form": 1400,
    "login": 3000,
    "signup": 3000,
    "table": 1500,
    "card": 1400,
}
DEFAULT_CAP = 1200
# القوالب والأكواد اللي كتبناها بنفسنا بتتحفظ كاملة: الستايل والسكريبت بتاعها
# لازم يوصلوا للبناء كاملين، مش متقصّين (طلب يوسف، ٢٨ ديسمبر).
CURATED_CAP = 80000


def cap_for(kind, author):
    if str(author or '').strip().lower() in ('yovia', 'كود يوفيا الداخلي'):
        return CURATED_CAP
    return CODE_CAP.get(kind, DEFAULT_CAP)

KIND_META = {
    "login":      ("صفحة/فورم تسجيل دخول", "auth", ["لوجين", "تسجيل دخول", "login", "sign in", "auth"]),
    "signup":     ("صفحة إنشاء حساب", "auth", ["انشاء حساب", "تسجيل حساب", "signup", "register", "auth"]),
    "hero":       ("قسم الهيرو (أول شاشة)", "layout", ["هيرو", "hero", "banner", "اول شاشة"]),
    "features":   ("قسم المميزات", "layout", ["مميزات", "features", "services", "خدمات"]),
    "pricing":    ("قسم الأسعار والباقات", "layout", ["اسعار", "باقات", "pricing", "plans"]),
    "gallery":    ("معرض صور", "layout", ["معرض", "صور", "gallery", "photos"]),
    "menu":       ("قائمة طعام / منيو", "layout", ["منيو", "قائمة طعام", "menu", "food"]),
    "testimonials": ("آراء العملاء", "layout", ["اراء", "تقييمات", "testimonials", "reviews"]),
    "faq":        ("الأسئلة الشائعة", "layout", ["اسئلة شائعة", "faq", "questions"]),
    "contact":    ("قسم تواصل معنا + فورم", "layout", ["تواصل", "اتصل بنا", "contact", "form"]),
    "cta":        ("قسم دعوة لاتخاذ إجراء", "layout", ["دعوة", "cta", "call to action"]),
    "stats":      ("قسم الأرقام والإحصائيات", "layout", ["احصائيات", "ارقام", "stats", "counters"]),
    "team":       ("قسم الفريق", "layout", ["فريق", "team", "people"]),
    "footer":     ("الفوتر", "layout", ["فوتر", "footer", "تذييل"]),
    "nav":        ("شريط التنقل / الهيدر", "component", ["نافبار", "هيدر", "navbar", "header", "menu bar"]),
    "form":       ("فورم جاهز", "component", ["فورم", "form", "input", "نموذج"]),
    "card":       ("كارت / بطاقة", "component", ["كارت", "بطاقة", "card", "tile"]),
    "table":      ("جدول بيانات", "component", ["جدول", "table", "data table", "list"]),
    "style":      ("ستايل CSS جاهز", "style", ["ستايل", "css", "style", "الوان", "تنسيق"]),
    "script":     ("سكربت جافاسكريبت", "script", ["جافاسكريبت", "javascript", "js", "تفاعل", "script"]),
    "template":   ("صفحة كاملة جاهزة", "template", ["قالب", "صفحة كاملة", "template", "page", "landing"]),
    "pattern":    ("نمط تصميم موقع معروف", "pattern", ["نمط", "ستايل موقع", "pattern", "like site"]),
    "snippet":    ("قطعة كود صغيرة", "snippet", ["سنبت", "snippet", "code", "كود"]),
    "site":       ("صفحة من موقع حقيقي", "site", ["موقع", "site", "page"]),
}


def fetch(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": "YoviaLibraryIndexer/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


def read_local(path):
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        return f.read()


def slugify(s):
    s = re.sub(r"[^a-z0-9]+", "-", str(s).lower()).strip("-")
    return s or "item"


def h8(s):
    return hashlib.sha1(s.encode("utf-8", "replace")).hexdigest()[:8]


def clip(s, n):
    s = str(s or "")
    return s if len(s) <= n else s[:n]


def strip_tags(html):
    t = re.sub(r"<script[\s\S]*?</script>", " ", html, flags=re.I)
    t = re.sub(r"<style[\s\S]*?</style>", " ", t, flags=re.I)
    t = re.sub(r"<[^>]+>", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def classify(code, hint=""):
    c = (code or "").lower()
    hint = (hint or "").lower()
    if re.search(r'type=["\']password["\']', c) and "<form" in c:
        return "signup" if re.search(r"confirm|sign\s*up|register|انشاء|تسجيل جديد", c + hint) else "login"
    if re.search(r"\b(pricing|price|plan|اشتراك|باقة)\b", c + " " + hint):
        return "pricing"
    if re.search(r"\b(testimonial|review|quote)\b", c + " " + hint):
        return "testimonials"
    if re.search(r"\b(faq|accordion)\b", c + " " + hint):
        return "faq"
    if "<form" in c:
        return "contact" if re.search(r"\b(contact|تواصل|اتصل)\b", c + " " + hint) else "form"
    if re.search(r"\b(gallery|carousel|photos?|portfolio)\b", c + " " + hint):
        return "gallery"
    if re.search(r"\b(menu|dish|منيو|اطباق)\b", c + " " + hint):
        return "menu"
    if re.search(r"\b(team|about us|فريق)\b", c + " " + hint):
        return "team"
    if re.search(r"\b(stat|counter|عدد|احصائ)\b", c + " " + hint):
        return "stats"
    if re.search(r"\b(feature|service|خدمات|مميزات)\b", c + " " + hint):
        return "features"
    if "<table" in c:
        return "table"
    return "hero"


def feature_tags(code):
    c = code or ""
    tags = set()
    if re.search(r"@media", c, re.I):
        tags.add("responsive")
        tags.add("موبايل")
    if re.search(r'dir=["\']rtl["\']', c, re.I) or re.search(r"[\u0600-\u06FF]", c):
        tags.add("rtl")
        tags.add("عربي")
    if re.search(r"display:\s*grid|grid-template", c, re.I):
        tags.add("grid")
    if re.search(r"display:\s*flex", c, re.I):
        tags.add("flex")
    if "<form" in c.lower():
        tags.add("form")
    if re.search(r"<canvas|<svg", c, re.I):
        tags.add("graphics")
    if re.search(r"bootstrap", c, re.I):
        tags.add("bootstrap")
    if re.search(r"tailwind", c, re.I):
        tags.add("tailwind")
    if re.search(r"dark", c, re.I):
        tags.add("dark")
    return sorted(tags)


def summarise(code, kind):
    """ملخص هيكلي قصير — ده اللي بيفضل في الصف لو الكود اتقص."""
    c = code or ""
    bits = []
    bits.append("%d سطر" % (c.count("\n") + 1))
    secs = len(re.findall(r"<section", c, re.I))
    if secs:
        bits.append("%d أقسام" % secs)
    if "<form" in c.lower():
        bits.append("فورم")
    if re.search(r"@media", c, re.I):
        bits.append("متجاوب")
    if re.search(r"grid-template", c, re.I):
        bits.append("grid")
    colors = re.findall(r"#[0-9a-fA-F]{6}", c)
    if colors:
        bits.append("ألوان: " + ", ".join(dict.fromkeys(colors))[:80])
    fonts = re.findall(r"font-family:\s*([^;\n]{3,60})", c, re.I)
    if fonts:
        bits.append("خط: " + fonts[0].strip()[:50])
    return " · ".join(bits)


def extract_pieces(html, source_key, source_url, author, license_name, base_tags,
                   quality=3, page_title="", batch="b1"):
    pieces = []
    html = html or ""
    if len(html.strip()) < 200:
        return pieces
    stem = slugify(re.sub(r"\.(html?|php)$", "", os.path.basename(source_url.split("?")[0])) or source_key)

    def add(kind, code, hint="", extra_tags=None, title_override=None):
        code = (code or "").strip()
        if len(code) < 120:
            return
        k = kind if kind in KIND_META else classify(code, hint)
        label, category, aliases = KIND_META[k]
        cap = cap_for(k, author)
        full_len = len(code)
        code = code[:cap]
        tags = sorted(set(list(base_tags) + list(extra_tags or []) + feature_tags(code)))
        title = title_override or (label + " — " + (page_title or stem))
        dedupe_key = hashlib.sha1((source_url + "|" + k + "|" + str(full_len) + "|" + h8(code)).encode()).hexdigest()
        pieces.append({
            "slug": source_key + "-" + stem + "-" + k + "-" + h8(code)[:8],
            "title": title,
            "title_ar": label + (" (" + page_title + ")" if page_title else ""),
            "kind": k,
            "category": category,
            "aliases": aliases + [stem],
            "tags": tags,
            "description": clip(strip_tags(code), 380),
            "use_when": "استخدمه لما الطلب يشبه القطعة دي (" + label + "). ابنِ عليه وكمّل الناقص.",
            "lang": "html",
            "code": code,
            "code_preview": clip(code, 1200),
            "summary": summarise(code, k) + (" · اتقص من %d حرف" % full_len if full_len > cap else ""),
            "source_url": source_url,
            "license": license_name,
            "author": author,
            "batch": batch,
            "quality": quality,
            "dedupe_key": dedupe_key,
        })

    for m in re.finditer(r"<style[^>]*>([\s\S]*?)</style>", html, re.I):
        css = m.group(1).strip()
        if len(css) > 400:
            add("style", css, title_override="ستايل CSS — " + (page_title or stem))
            break

    for m in re.finditer(r"<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)</script>", html, re.I):
        js = m.group(1).strip()
        if len(js) > 600 and re.search(r"addEventListener|querySelector|function|=>", js):
            add("script", js, title_override="سكربت تفاعل — " + (page_title or stem))
            break

    m = re.search(r"<(header|nav)\b[\s\S]{0,20000}?</\1>", html, re.I)
    if m:
        add("nav", m.group(0), "navbar header")

    for sec in re.finditer(r"<section\b[^>]*>[\s\S]{0,30000}?</section>", html, re.I):
        add(classify(sec.group(0)), sec.group(0))

    if not re.search(r"<section[\s\S]*<form", html, re.I):
        for f in re.finditer(r"<form\b[\s\S]{0,12000}?</form>", html, re.I):
            add(classify(f.group(0)), f.group(0))

    m = re.search(r"<footer\b[\s\S]{0,20000}?</footer>", html, re.I)
    if m:
        add("footer", m.group(0))

    if len(html) <= 120000:
        add("template", html, title_override="صفحة كاملة — " + (page_title or stem), extra_tags=["full page"])
    return pieces


def load_sources(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def mgd_rows(src, batch):
    """madegooddesigns.com: 99 قالب صفحة واحدة مجانية (أكل/ضيافة) — كل قالب صفحة HTML كاملة + DESIGN.md.
    الترخيص: الاستخدام والتعديل مجاني، والكريدت مطلوب عند إعادة نشر الشاشات (صفحة الشروط مسجلة في كل صف)."""
    rows = []
    index_url = src.get("index") or "https://madegooddesigns.com/inspiration/ui/website-templates"
    html = fetch(index_url, timeout=40)
    detail = sorted(set(re.findall(r"/inspiration/ui/([a-z0-9-]+-[0-9a-f]{12})", html)))
    only = [w.lower() for w in (src.get("keywords") or [])]
    seen = []
    for slug in detail:
        if slug in seen:
            continue
        if only and not any(("-" + w + "-") in ("-" + slug + "-") for w in only):
            continue
        seen.append(slug)
    print("mgd found %d templates" % len(seen), file=sys.stderr)
    cache = os.path.join(HERE, ".cache", "mgd")
    os.makedirs(cache, exist_ok=True)

    def grab(slug):
        tid = slug[-12:]
        cp = os.path.join(cache, slug + ".html")
        mp = os.path.join(cache, slug + ".md")
        page, design = None, ""
        if os.path.exists(cp):
            page = read_local(cp)
        else:
            try:
                page = fetch("https://madegooddesigns.com/inspiration/ui/raw/" + tid + ".html", timeout=30)
                with open(cp, "w", encoding="utf-8") as f:
                    f.write(page)
            except Exception as e:  # noqa: BLE001
                print("skip " + slug + " (" + str(e) + ")", file=sys.stderr)
                return None
        if os.path.exists(mp):
            design = read_local(mp)
        else:
            try:
                design = fetch("https://madegooddesigns.com/inspiration/ui/raw/" + tid + ".md", timeout=30)
                with open(mp, "w", encoding="utf-8") as f:
                    f.write(design)
            except Exception:  # noqa: BLE001
                design = ""
        return (slug, page, design)

    fetched = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        for res in ex.map(grab, seen):
            if res:
                fetched[res[0]] = (res[1], res[2])
    print("mgd fetched %d/%d" % (len(fetched), len(seen)), file=sys.stderr)

    for slug in seen:
        if slug not in fetched:
            continue
        page, design = fetched[slug]
        page_url = "https://madegooddesigns.com/inspiration/ui/" + slug
        if len(page) < 800 or "<html" not in page.lower():
            continue
        title = ""
        m = re.search(r"<title[^>]*>([\s\S]{0,140}?)</title>", page, re.I)
        if m:
            title = strip_tags(m.group(1)).split("·")[0].strip()
        bits = slug.split("-")
        device = "mobile" if "mobile" in bits else "web"
        kind_word = ""
        for w in ("restaurant", "bakery", "cafe", "bar", "coffee", "cafe", "espresso", "bistro", "deli", "food", "catering", "pizza", "brunch"):
            if w in bits:
                kind_word = w
                break
        style = ""
        for w in ("retro", "editorial", "playful", "luxury", "minimal", "corporate", "bento", "bold", "organic", "classic", "modern"):
            if w in bits:
                style = w
                break
        ar_map = {"restaurant": "مطعم", "bakery": "مخبز وحلويات", "cafe": "كافيه", "bar": "بار", "coffee": "كافيه",
                  "bistro": "بيسترو", "deli": "دلي", "food": "أكل", "catering": "كاترينج", "pizza": "بيتزا", "brunch": "برنش"}
        ar_kind = ar_map.get(kind_word, "مطعم/ضيافة")
        style_ar = {"retro": "ريترو", "editorial": "إديتوريال", "playful": "مرح", "luxury": "فاخر", "minimal": "مينيمال",
                    "corporate": "كوربوريت", "bento": "بينتو", "bold": "جريء", "organic": "طبيعي", "classic": "كلاسيك",
                    "modern": "حديث"}.get(style, "")
        layout = ""
        for w in ("bento", "band", "folio", "menu", "reserve", "concierge", "atlas", "ledger", "grid", "split", "story"):
            if w in bits:
                layout = w
                break
        tags = ["madegooddesigns", "food", "hospitality", device, ar_kind]
        if style:
            tags += [style, style_ar]
        if layout:
            tags.append(layout)
        colors = re.findall(r"#[0-9a-fA-F]{6}", design[:1500])
        summary = summarise(page, "template")
        if design:
            tokens = []
            for line in design.splitlines():
                if re.match(r"^(name|description|accent|primary|background|fonts|sections|responsive|best for)", line.strip(), re.I):
                    tokens.append(line.strip())
                if len(" · ".join(tokens)) > 900:
                    break
            if tokens:
                summary = (summary + " · " + " · ".join(tokens))[:1400]
        rows.append({
            "slug": "mgd-" + slug,
            "title": (title or slug) + (" (موبايل)" if device == "mobile" else ""),
            "title_ar": "قالب %s %s%s — Made Good Designs" % (ar_kind, ("فاخر " if style == "luxury" else ""), ("موبايل" if device == "mobile" else "صفحة كاملة")),
            "kind": "template",
            "category": "restaurant" if kind_word in ("restaurant", "bistro", "deli", "catering", "pizza") else ("bakery" if kind_word == "bakery" else "food"),
            "aliases": [kind_word or "restaurant", style, layout, device, ar_kind, "madegooddesigns", slug],
            "tags": sorted(set(tags)),
            "description": clip(strip_tags(page)[:900], 380),
            "use_when": "قالب %s كامل (%s) بستايل %s — استخدمه كأساس للمحتوى العربي وبدّل النصوص." % (ar_kind, device, style_ar or "حديث"),
            "lang": "html",
            "code": page,  # صفحة كاملة — من غير قص
            "code_preview": clip(page, 1400),
            "summary": summary,
            "source_url": page_url,
            "license": "مجاني للاستخدام والتعديل — كريدت Made Good Designs عند إعادة نشر الشاشات (madegooddesigns.com/inspiration/ui/terms)",
            "author": "Made Good Designs",
            "batch": batch,
            "quality": 4,
            "dedupe_key": hashlib.sha1(("mgd|" + slug).encode()).hexdigest(),
        })
    return rows


def html5up_rows(src, batch):
    """HTML5 UP: قوالب مجانية بترخيص CC BY 3.0. الديمو بيحمّل CSS خارجي، فبنجيبه ونحطه inline
    عشان الصفحة تطلع كاملة ومستقلة (شرط إن الموقع يطلع كامل)."""
    rows = []
    for name in src.get("templates", []):
        base = "https://html5up.net/uploads/demos/" + name + "/"
        try:
            page = fetch(base + "index.html", timeout=30)
        except Exception as e:  # noqa: BLE001
            print("skip html5up " + name + " (" + str(e) + ")", file=sys.stderr)
            continue
        css = ""
        try:
            css = fetch(base + "assets/css/main.css", timeout=30)
        except Exception:  # noqa: BLE001
            css = ""
        if css:
            page = re.sub(r'<link[^>]+href="assets/css/main\.css"[^>]*>', "<style>\n" + css + "\n</style>", page, count=1, flags=re.I)
        title = name
        m = re.search(r"<title[^>]*>([\s\S]{0,120}?)</title>", page, re.I)
        if m:
            title = strip_tags(m.group(1)) or name
        rows.append({
            "slug": "html5up-" + slugify(name),
            "title": title + " (HTML5 UP)",
            "title_ar": "قالب HTML5 UP: " + name,
            "kind": "template",
            "category": "landing",
            "aliases": [name, "html5up", "html5 up", "قالب مجاني", "landing"],
            "tags": ["html5up", "free-template", "cc-by-3.0", "responsive", "landing"],
            "description": clip(strip_tags(page), 380),
            "use_when": "قالب صفحة كاملة من HTML5 UP بستايل %s — استخدمه كأساس وبدّل المحتوى للعربي." % name,
            "lang": "html",
            "code": page,
            "code_preview": clip(page, 1400),
            "summary": summarise(page, "template"),
            "source_url": base + "index.html",
            "license": "CC BY 3.0 — كريدت HTML5 UP (html5up.net/license)",
            "author": "HTML5 UP",
            "batch": batch,
            "quality": 3,
            "dedupe_key": hashlib.sha1(("html5up|" + name).encode()).hexdigest(),
        })
    return rows


def rows_from_source(src, batch):
    rows = []
    stype = src.get("type", "raw")
    key = src.get("key") or "src"
    author = src.get("author") or ""
    lic = src.get("license") or ""
    tags = src.get("tags") or []
    quality = int(src.get("quality", 3))

    if stype == "html5up":
        return html5up_rows(src, batch)

    if stype == "snippets":
        d = os.path.join(ROOT, src["dir"])
        meta = {}
        mp = os.path.join(d, "meta.json")
        if os.path.exists(mp):
            with open(mp, "r", encoding="utf-8") as f:
                meta = json.load(f)
        for name in sorted(os.listdir(d)):
            if name.endswith(".json") or name.startswith("."):
                continue
            m = meta.get(name)
            if not m:
                continue
            code = read_local(os.path.join(d, name))
            if len(code.strip()) < 80:
                continue
            lang = m.get("lang") or os.path.splitext(name)[1].lstrip(".")
            AR_LANG = {"python": "بايثون", "javascript": "جافاسكريبت", "typescript": "تايبسكريبت", "csharp": "سي شارب",
                       "cpp": "سي بلس بلس", "java": "جافا", "php": "بي إتش بي", "sql": "إس كيو إل",
                       "css": "سي إس إس", "html": "إتش تي إم إل"}
            tags = list(dict.fromkeys([t for t in (m.get("tags") or []) if t] + [lang, AR_LANG.get(lang, "")]))
            tags = [t for t in tags if t]
            fw = m.get("framework") or ""
            if fw:
                tags.append(fw)
            rows.append({
                "slug": key + "-" + slugify(os.path.splitext(name)[0]),
                "title": m.get("title") or name,
                "title_ar": m.get("title_ar") or m.get("title") or name,
                "kind": m.get("kind") or "snippet",
                "category": m.get("category") or "",
                "aliases": list(m.get("aliases") or []) + [lang],
                "tags": tags,
                "description": m.get("description") or "",
                "use_when": m.get("use_when") or "",
                "lang": lang,
                "code": code,
                "code_preview": clip(code, 1200),
                "summary": summarise(code, m.get("kind") or "snippet") + (" · " + fw if fw else ""),
                "source_url": m.get("source_url") or ("yovia://library/" + src["dir"] + "/" + name),
                "license": m.get("license") or src.get("license") or "كود يوفيا الداخلي",
                "author": m.get("author") or author or "Yovia",
                "batch": batch,
                "quality": int(m.get("quality", quality)),
                "dedupe_key": hashlib.sha1((key + "|" + name + "|" + h8(code)).encode()).hexdigest(),
            })
        return rows

    if stype == "mgd":
        return mgd_rows(src, batch)

    if stype == "files":
        d = os.path.join(ROOT, src["dir"])
        meta = {}
        meta_path = os.path.join(d, "meta.json")
        if os.path.exists(meta_path):
            with open(meta_path, "r", encoding="utf-8") as f:
                meta = json.load(f)
        for name in sorted(os.listdir(d)):
            if not name.endswith((".html", ".htm")):
                continue
            m = meta.get(name, {})
            html = read_local(os.path.join(d, name))
            rows.append({
                "slug": m.get("slug") or (key + "-" + slugify(name.replace(".html", ""))),
                "title": m.get("title") or name,
                "title_ar": m.get("title_ar") or m.get("title") or name,
                "kind": m.get("kind", "template"),
                "category": m.get("category", ""),
                "aliases": m.get("aliases", []),
                "tags": sorted(set(list(m.get("tags", [])) + list(tags))),
                "description": m.get("description", ""),
                "use_when": m.get("use_when", ""),
                "lang": m.get("lang", "html"),
                "code": clip(html, cap_for(m.get("kind", "template"), m.get("author") or author)),
                "code_preview": clip(html, 1200),
                "summary": summarise(html, m.get("kind", "template")),
                "source_url": m.get("source_url", "yovia://library/" + src["dir"] + "/" + name),
                "license": m.get("license", "كود يوفيا الداخلي"),
                "author": m.get("author", author or "Yovia"),
                "batch": batch,
                "quality": int(m.get("quality", quality)),
                "dedupe_key": hashlib.sha1((key + "|" + name + "|" + h8(html)).encode()).hexdigest(),
            })

    elif stype == "local":
        d = os.path.join(ROOT, src["dir"])
        files = sorted(globmod.glob(os.path.join(d, src.get("glob", "*.html"))))
        if src.get("files"):
            files = [os.path.join(ROOT, p) for p in src["files"]]
        for path in files:
            if not os.path.isfile(path):
                continue
            html = read_local(path)
            title = src.get("title_map", {}).get(os.path.basename(path), "")
            if not title:
                m = re.search(r"<title[^>]*>([\s\S]{0,120}?)</title>", html, re.I)
                title = strip_tags(m.group(1)) if m else os.path.basename(path)
            rel = os.path.relpath(path, ROOT)
            rows += extract_pieces(html, key, rel, author, lic, tags, quality, page_title=title, batch=batch)

    elif stype == "raw":
        for entry in src.get("files", []):
            url = entry["url"] if isinstance(entry, dict) else entry
            try:
                html = fetch(url)
            except Exception as e:  # noqa: BLE001
                print("skip " + url + " (" + str(e) + ")", file=sys.stderr)
                continue
            title = entry.get("title", "") if isinstance(entry, dict) else ""
            if not title:
                m = re.search(r"<title[^>]*>([\s\S]{0,120}?)</title>", html, re.I)
                title = strip_tags(m.group(1)) if m else os.path.basename(url)
            extra = entry.get("tags", []) if isinstance(entry, dict) else []
            rows += extract_pieces(html, key, url, author, lic, list(tags) + list(extra), quality,
                                   page_title=title, batch=batch)
    return rows


def sql_literal(v):
    if v is None:
        return "null"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, list):
        if not v:
            return "'{}'"
        inner = ",".join('"' + str(x).replace('\\', '\\\\').replace('"', '\\"') + '"' for x in v)
        return "'{" + inner + "}'"
    s = str(v).replace("$YV$", "$ YV $")
    return "$YV$" + s + "$YV$"


COLS = ["slug", "title", "title_ar", "kind", "category", "aliases", "tags", "description",
        "use_when", "lang", "code", "code_preview", "summary", "source_url", "license",
        "author", "batch", "quality", "dedupe_key"]


def upsert_sql(rows):
    out = []
    for r in rows:
        out.append("(" + ",".join(sql_literal(r.get(c)) for c in COLS) + ")")
    return ("insert into public.yovia_library (" + ",".join(COLS) + ") values\n" + ",\n".join(out) +
            "\non conflict (slug) do update set " +
            ",".join(c + "=excluded." + c for c in COLS if c != "slug") + ", updated_at=now();")


def push_mgmt(rows, chunk=6):
    pat = os.environ.get("SUPABASE_ACCESS_TOKEN", "")
    ref = os.environ.get("SUPABASE_PROJECT_REF", "")
    if not pat or not ref:
        raise SystemExit("SUPABASE_ACCESS_TOKEN / SUPABASE_PROJECT_REF مطلوبين لـ --via mgmt")
    url = "https://api.supabase.com/v1/projects/" + ref + "/database/query"
    done = 0
    for i in range(0, len(rows), chunk):
        part = rows[i:i + chunk]
        req = urllib.request.Request(url, data=json.dumps({"query": upsert_sql(part)}).encode(), headers={
            "Authorization": "Bearer " + pat, "Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=120) as resp:
            resp.read()
        done += len(part)
        print("pushed %d/%d" % (done, len(rows)), file=sys.stderr)
    return done


def push_rest(rows, chunk=20):
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_KEY", "")
    if not url or not key:
        raise SystemExit("SUPABASE_URL / SUPABASE_SERVICE_KEY مطلوبين لـ --via rest")
    done = 0
    for i in range(0, len(rows), chunk):
        part = rows[i:i + chunk]
        req = urllib.request.Request(url + "/rest/v1/yovia_library?on_conflict=slug",
                                     data=json.dumps(part).encode(), headers={
                "apikey": key, "Authorization": "Bearer " + key, "Content-Type": "application/json",
                "Prefer": "resolution=merge-duplicates,return=minimal"}, method="POST")
        with urllib.request.urlopen(req, timeout=60) as resp:
            resp.read()
        done += len(part)
        print("pushed %d/%d" % (done, len(rows)), file=sys.stderr)
    return done


def load_state():
    if os.path.exists(STATE_PATH):
        with open(STATE_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"slugs": []}


def save_state(state):
    with open(STATE_PATH, "w", encoding="utf-8") as f:
        json.dump(state, f)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sources", default=os.path.join(HERE, "sources.json"))
    ap.add_argument("--push", action="store_true")
    ap.add_argument("--via", choices=["mgmt", "rest"], default="rest")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--out", default="")
    ap.add_argument("--batch", default="b1")
    ap.add_argument("--resume", action="store_true")
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()

    state = load_state()
    done_slugs = set() if args.force else set(state.get("slugs", []))
    sources = load_sources(args.sources)
    rows, seen = [], set()
    for src in sources:
        if not src.get("enabled", True):
            continue
        try:
            got = rows_from_source(src, args.batch)
        except Exception as e:  # noqa: BLE001
            print("source failed: " + str(src.get("key")) + " (" + str(e) + ")", file=sys.stderr)
            continue
        kept = 0
        for r in got:
            if r["slug"] in seen:
                continue
            if args.resume and r["slug"] in done_slugs:
                continue
            seen.add(r["slug"])
            rows.append(r)
            kept += 1
        print("%-30s %4d pieces (kept %d)" % (src.get("key"), len(got), kept), file=sys.stderr)
        if args.limit and len(rows) >= args.limit:
            rows = rows[:args.limit]
            break

    print("total pieces: %d" % len(rows), file=sys.stderr)
    if args.out:
        with open(args.out, "w", encoding="utf-8") as f:
            json.dump(rows, f, ensure_ascii=False)
    if args.push and rows:
        n = push_mgmt(rows) if args.via == "mgmt" else push_rest(rows)
        state["slugs"] = sorted(done_slugs | {r["slug"] for r in rows})
        save_state(state)
        print("pushed rows: %d" % n, file=sys.stderr)
    elif args.dry_run:
        print(json.dumps([{k: r[k] for k in ("slug", "title", "kind", "category")} for r in rows],
                         ensure_ascii=False, indent=1)[:4000])


if __name__ == "__main__":
    main()
