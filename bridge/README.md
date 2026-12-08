# Yovia <-> Claude <-> Antigravity Bridge

جسر برمجي بدون أي مكتبات خارجية يربط بين **Claude** و**Antigravity (Gemini)** و**Yovia-1** في مكان واحد.

## 1. الإعداد
انسخ `.env.example` إلى `.env` وحط المفاتيح المتاحة عندك:
- `ANTHROPIC_API_KEY`: لربط Claude عبر Anthropic API (أو استخدم `--claude-cli` لو عندك Claude Code CLI مسطّب).
- `GEMINI_API_KEY`: لربط Gemini / Antigravity.
- `YOVIA_API_URL` و `YOVIA_API_KEY`: لاختبار وتشغيل Yovia API.

## 2. الأوامر
```bash
# فحص حالة الجسر
node bridge/bridge.mjs health

# تشغيل سيرفر HTTP المحلي للبرنامج (http://127.0.0.1:4321)
node bridge/bridge.mjs serve

# التعاون المشترك بين كلود وأنتي جرافيتي على مهمة واحدة
node bridge/bridge.mjs collaborate "صمم خطة داتا لتدريب يوفيا لخدمة عملاء التجارة الإلكترونية"

# توليد داتا تدريب إضافية نظيفة لـ Yovia-1 تلقائياً
node bridge/bridge.mjs generate-data --topic "محاسبة ومبيعات باللهجة المصرية" --count 20
python training/build_dataset.py

# تبادل مهام عن طريق ملفات Handoff (حتى بدون API Keys)
node bridge/bridge.mjs handoff --from antigravity --to claude --title "مراجعة API" "راجع api/plan.js"
```
