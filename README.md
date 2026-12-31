# مساعدي — Masaedy

تطبيق ذكاء اصطناعي عربي (PWA): شات، صور، وتعديل صور بالذكاء الاصطناعي.
An Arabic AI assistant PWA: chat with streaming replies, send photos, and edit photos with AI.

## المزوّدون / Providers

| المزوّد | المفتاح | ملاحظات |
| --- | --- | --- |
| **Google Gemini** (افتراضي) | مجاني من [Google AI Studio](https://aistudio.google.com/apikey) | من غير كارت ولا دفع. الشات والصور شغالين؛ تعديل الصور على الخطة المجانية بيتحدد بكوتة جوجل. |
| Experiential Labs (اختياري) | من platform.experientiallabs.ai | بوابة متوافقة مع OpenAI. محتاجة كارت متأكد، ولو مش متأكد بترجع `402 card_required` والتطبيق بيشرحها بالعربي. |

## المفتاح / The API key

- التطبيق بيطلب المفتاح أول مرة، وبيحفظه في `localStorage` على جهاز المستخدم بس.
- شاشة الإعدادات بتعرضه **مقنّع** (أول 4 وآخر 4 حروف) مع تغيير / اختبار / مسح.
- **مفيش أي مفتاح في الريبو ولا في الكود ولا في أي commit.** مفيش placeholders شبه حقيقية.
- المفتاح بيتبعت في هيدر `x-goog-api-key` (Gemini) أو `Authorization: Bearer` (البوابة) للطلبات بس.

## الملفات / Files

```
index.html            # versionless boot shell (لا يحتوي أي رقم بناء)
build.json            # {"v":"v1"} — مصدر الإصدار الوحيد
css/app.css           # واجهة زجاجية داكنة، RTL، موبايل أولًا + landscape
js/core.js            # تخزين، أدوات، أيقونات، markdown-lite
js/api.js             # Gemini + البوابة: شات ستريمنج، رؤية، تعديل صور، أخطاء عربية
js/ui.js              # الشاشات: شات، محادثات، إعدادات، محرر صور
sw.js                 # service worker (shell network-first، أصول بإصدار cache-first)
manifest.webmanifest  # PWA
icons/                # أيقونات 192/512/maskable/apple
fonts/                # Cairo (woff2, مستضافة محليًا)
```

### التحديث الذاتي / Self-updating shell

`index.html` ما فيهوش رقم بناء. بيقرأ `build.json` بـ `cache: no-store`، وبيحمّل
`css/app.css?v=<build>` و`js/core.js|api.js|ui.js?v=<build>`. يعني صفحة قديمة متخزنة
في الكاش أو تطبيق مثبّت مش ممكن يثبّت JS قديم. لتحديث نسخة: غيّر `build.json` بس.

## التشغيل محليًا

```bash
python3 -m http.server 8080   # أي سيرفر ستاتيك
```

## ملاحظات

- الصور بتتصغّر على الجهاز (canvas، 1280px للشات و1536px للتعديل) قبل أي رفع.
- تعديل الصور: Gemini `generateContent` مع `inline_data`، والنتيجة part فيها `inlineData`.
  بيجرّب `gemini-3.1-flash-image` وبعدين `gemini-2.5-flash-image`.
- الأخطاء كلها بتظهر بالعربي مع زرار حل (مفتاح غلط، كوتة، شبكة، 402 كارت) — مفيش JSON خام.
- `?demo=402` / `?demo=429img` / `?demo=401` / `?demo=chat` هوكس تشخيص لتصوير حالات الواجهة.

Built for Fady Merzk.
