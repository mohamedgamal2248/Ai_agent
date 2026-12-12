# AiWay (ai-agent)

واجهة محادثة عربية (`index.html`) مع أدوات تنفيذ سحابية عبر Vercel Sandbox (`api/sandbox.js`).

## Environment variables

- `AIWAY_SANDBOX_SECRET`: مفتاح لا يقل عن 24 حرفاً، ويُدخل نفس المفتاح في إعدادات التطبيق ← الأدوات.

الـ API بيتصل بـ Vercel Sandbox عن طريق OIDC تلقائياً داخل Vercel، فمش محتاج `VERCEL_TOKEN`.

## Project structure

```
index.html            # HTML markup only; loads css/ and js/ in order
css/
  base.css            # theme variables, icons, base layout, chat, typewriter
  layout.css          # header, popovers, code blocks, preview, settings
  agent.css           # agent cards, plan/review sheets, permission & ask-user dialogs
  features.css        # voice, sub-agents, MCP, multi-agent progress, smart bar
js/                   # classic scripts sharing one global scope — ORDER MATTERS
  config.js           # default rules, state, storage helpers
  memory.js           # local long-term memory (IndexedDB)
  ui.js               # clipboard, markdown, main UI, smart commands
  search.js           # attachments, web search (Jina / Exa / Tavily), agentic search
  llm.js              # AutoCompact, LLM + tool loop, streaming typewriter
  workspace.js        # workspace FS, tool schemas, verify_code, cost, run_code, harness
  review.js           # animated cards, change review, permission mode, ask_user, zip
  files-ui.js         # file manager, mode switch, model picker, HTML preview
  agents.js           # sub-agents and multi-agent orchestration
  mcp.js              # remote MCP tools
  settings.js         # settings panels (defines setO)
  voice.js            # voice input and read-aloud
  economy.js          # token economy panel
  cloud-sandbox.js    # Vercel Sandbox client tools (calls api/sandbox.js)
api/sandbox.js        # Vercel Function: Vercel Sandbox backend
```

Files after `settings.js` wrap `setO` (`const _o=setO; setO=function(){...}`), so they must stay after it.

## Token economy (how requests are built)

- **Stable system prompt**: rules, always-on skills and a fixed skills index only. Nothing that changes per turn goes there, so provider prompt caching keeps working.
- **Per-turn context** (loaded skills, memory, local files, web research, project map, planner brief) is sent as labelled messages *after* the user's latest message (`ctxInsert` in `js/llm.js`).
- **Tool-scoped rules**: `agentRules()` in `js/search.js` only describes tools loaded in the request.
- **Adaptive reasoning** (`pickEffort` in `js/llm.js`) on OpenRouter: `minimal` for short chat, `low` for explanations, `medium` for coding/analysis, `high` after a failed tool/check or for the Multi-Agent planner. A fixed level in the Reasoning selector overrides it.
- **Action log**: past assistant turns keep a one-line `[سجل تلقائي …]` of the tools they ran.

## Completion gates (Coding mode)

1. **verify_code** (local, automatic) after any code change.
2. **Test gate**: if the last `run_code` / `cloud_test` failed, the agent cannot finish; it gets up to 2 repair rounds, then the reply is marked ⚠️ incomplete.
3. **Review gate** (opt-in, Settings → Multi Agent → «مراجِع أقوى في وضع Coding»): the reviewer model set in that tab reads the changed files once; real issues go back to the agent for one repair round. Costs one extra request per task.

`AGENTS.md` (any case) is included automatically in the project context (up to 6000 chars).

## Personal agent (current build)

AiWay now runs as a single personal-agent mode. The Coding and Multi Agent modes are retired: their buttons are hidden, `CODE()` is always false, and `S.mode` is always `chat`. Their code remains inactive in the bundle.

`js/personal.js` adds these tools:

| Tool | What it does |
|---|---|
| `create_document` | Creates real downloadable PDF, Word, Excel, CSV, HTML, Markdown and text files. PDFs are rendered from Markdown through `html-to-image` and `jsPDF`, so Arabic shaping and RTL come out right. Pages break between blocks, not mid-line. |
| `python` | Runs Python in a Pyodide Worker. It handles charts (matplotlib figures are returned as images), files saved to `/output` (offered for download) and attached text files (read from `/data`). Variables persist within a chat. |
| `reminders` | Adds, lists and cancels reminders. They fire as browser notifications with a sound while the site is open. |
| `weather` | Gets current weather and the forecast from Open-Meteo. No key needed. |
| `generate_image` | Generates images through OpenRouter image models. It needs an OpenRouter provider. The model is set in Settings → Tools. |

Generated files are stored in their own IndexedDB database (`AiWayOutputs`). A chat message keeps only `{id,name,mime,size}`, and the model never sees file bytes.

The libraries are vendored in `vendor/` and loaded only when a tool first needs them: jsPDF (MIT), html-to-image (MIT), docx (MIT) and SheetJS mini (Apache-2.0).

Tools that a message obviously needs are preloaded by keyword, for example pdf / word / excel / ملف / تقرير → `create_document`. This saves a `tool_search` round.

### Extras (`js/extras.js`, `api/search.js`)

- **Agent Skills (SKILL.md)**
  - Imports skills from a GitHub folder or repo, a raw link, a zip file or pasted text (Settings → Skills).
  - Only the name and description sit in the skills index. `load_skill` loads the instructions.
  - `skill_file` reads bundled files on demand. Scripts are mounted for `python` at `/data/skills/<id>/`.
  - `skill_create` lets the agent save a repeatable workflow as a skill. Skills can be exported as `SKILL.md`.
- **Profile**
  - Persona (`SOUL`) and "about me" (`USER`). Both are stable system-prompt blocks, so they stay in the cache.
- **`chat_search`**
  - Recalls things said in past conversations saved on the device.
- **Office attachments**
  - DOCX and PPTX are read as Markdown, and XLSX/XLS/ODS as CSV.
  - `create_document` also writes **PPTX** (RTL-aware, through PptxGenJS).
- **My files**
  - Lists every generated file, with open, download and delete.
- **Model fallback**
  - On 429, 5xx or a network error before any output, the request is retried on a backup model. The default with OpenRouter is `openrouter/free`.
- **Vision router**
  - When the OpenRouter model cannot see images, a free vision model describes them first.
- **Approvals and tool rules**
  - The user is asked before paid actions (image generation). Optionally, also before MCP tools.
  - Blocked words are refused in any tool input.
  - The system prompt treats web, file and tool content as data, not instructions.
- **Free web search**
  - `/api/search` uses DuckDuckGo HTML, with Bing as a fallback. It is the default when no Jina key is set, and the fallback when a keyed provider rejects the key.
- **Deep research skill (`c_deep`)**
  - Splits a question into sub-topics, searches in parallel, verifies sources and writes a cited report that can be saved as PDF or Word.

## بحث Meta المدمج وأسعار Muse
- مزوّد بحث جديد اسمه **Meta (بحث Muse المدمج)**. بيستخدم أداة `web_search` في Responses API (`/api/meta/v1/responses`) بمفتاح مزوّد Meta المحفوظ.
- بيتفعّل تلقائياً مرة واحدة بس لو كان البحث على "مجاني" وفيه مفتاح Meta.
- استدعاء واحد بيرجّع ملخص ومصادر، بدل خطة فيها كذا استعلام.
- التكلفة = توكنز نموذج البحث + 2.5$ لكل 1000 استعلام. بتتسجّل في استهلاك الرسالة.
- الإعدادات ← بحث الويب: نموذج البحث (الافتراضي هو أرخص نموذج Ember متاح)، وحجم سياق البحث (low/medium/high).
- أسعار Muse مسجّلة في `COST_PRICES` بالدولار لكل مليون توكن:
  - Wonder: 4 / 20
  - Spark 1.1–1.3: 1.25 / 4.25
  - Ember 1.0: 0.10 / 0.50، وبتتضاعف ×3 لو المدخلات أكتر من 200K
  - Contributor: 0.10 / 0.20
  - Ember 1.1: مجاني حتى 15 ديسمبر 2026

## إضافات `js/plus.js`
- **بحث Meta التلقائي:** لو المزوّد الحالي Meta، البحث بيشتغل لوحده لما السؤال يحتاج معلومات حديثة، حتى لو زر البحث مقفول. زر الكرة الأرضية بيشغّله ويقفله، والإعدادات المحفوظة مبتتغيّرش.
- **تخزين نتائج البحث مؤقتاً:** نفس السؤال خلال 60 دقيقة (قابلة للتعديل) بيترد من غير بحث جديد مدفوع.
- **لوحة الاستهلاك:** التكلفة اليومية حسب النموذج والأداة لآخر 7 أو 30 أو 90 يوم.
- **ذاكرتي:** بتلخّص المحادثات القديمة لمعلومات عنك تلقائياً (في الخلفية، بأرخص نموذج متاح). تقدر تراجعها وتعدّلها وتحذفها.
- **التطبيق (PWA):** تثبيت على الموبايل والكمبيوتر، والواجهة بتفتح من غير نت، والتذكيرات بتوصل كإشعارات عبر الـ Service Worker. الإشعار مش هيوصل والتطبيق مقفول تماماً، لأن ده محتاج سيرفر Push.
- **إعدادات مبسّطة:** وضع بسيط افتراضي فيه كارت «إعداد سريع»، وزر «عرض الإعدادات المتقدمة» بيظهر الباقي.

## الأسئلة التوضيحية (`js/ask.js`)
- لو الطلب غامض أو ناقصه معلومة مهمة، المساعد بيستدعي `ask_user`. بتطلع لوحة فوق مربع الكتابة، فيها حتى 3 أسئلة، ولكل سؤال 2–4 اختيارات، والاختيار المقترح عليه علامة.
- تقدر تختار بالضغط أو بالأرقام 1–4، أو تكتب إجابة تانية (في اللوحة أو في مربع الكتابة العادي). وزر «تخطّي» أو Esc بيخلّي المساعد يختار بنفسه.
- بعد الإجابة الرد بيكمّل على طول، واختياراتك بتظهر في كارت «اختياراتك» فوق الرد.
- تقدر تقفل الأداة من الإعدادات ← الأدوات ← «أسئلة توضيحية».

## توليد الصور (`js/image.js`)
- أي طلب صورة في الشات بيستدعي `generate_image` تلقائياً. لو فيه مفتاح Meta بيستخدم `muse-image-1.0` عبر `/api/meta/v1/images/generations` من غير نافذة موافقة.
- أثناء التوليد بيظهر placeholder متحرك (aurora + shimmer + عداد ثواني)، وبعدها كارت فيه الصورة وبادج الدقة وزرار «فتح» و«تنزيل».
- «تنزيل» بينزل الملف الأصلي بالدقة الكاملة، و«فتح» بيفتح viewer فيه zoom وزرار تنزيل.
- المحرك بيتغير من الإعدادات ← الأدوات (تلقائي / Meta Muse Image / OpenRouter). التكلفة التقديرية ‎$0.01‎ للصورة بتتسجل في الاستهلاك.

## تطبيق Android (`android/`)
- غلاف native خفيف (WebView) بيفتح الموقع المنشور، فأي تحديث للموقع بيوصل للتطبيق تلقائياً.
- رابط التنزيل: `/downloads/AiWay.apk` (وبيظهر زرار «تطبيق Android» في الشريط الجانبي لما تفتح الموقع من متصفح Android).
- `js/app.js` جسر بيشتغل جوا التطبيق بس: التنزيلات (`blob:`) بتتحفظ في `Download/AiWay`، و«فتح» بيفتح الملف بتطبيق مناسب، وزرار الرجوع بيقفل الطبقات المفتوحة.
- البناء من غير Gradle:
  ```bash
  apt-get install -y android-sdk-platform-23 aapt dalvik-exchange zipalign apksigner
  KS_PASS=... android/build.sh   # محتاج android/aiway.keystore (مش في git)
  ```
- لازم تحتفظ بنفس الـ keystore عشان التحديثات تتثبت فوق النسخة القديمة.

## الـ core
- `core/` كود من غير DOM بيشتغل في الصفحة وفي Node:
  - `caps.js`: نافذة الـ context وقدرات كل نموذج.
  - `provider.js`: adapter المزوّد وقراءة الـ stream.
  - `registry.js`: بيانات كل أداة (قراءة ولا كتابة، فين بتشتغل، المهلة).
  - `run.js`: كائن التشغيل والحدود والأحداث.
  - `context.js`: قص السجل والملخص وتصغير نتائج الأدوات.
  - `loop.js`: حلقة الـ agent الوحيدة؛ الصفحة بتستخدمها وبتضيف الرسم عن طريق hooks.
- `tests/eval/core.mjs` بيشغّل مهام التقييم على حلقة الـ core، ومع `--compare` بيقارنها بتقرير حلقة الصفحة.

## التخزين
- البيانات في IndexedDB `AiWayData`: الإعدادات، والمفاتيح، وكل محادثة، وكل رسالة في سجل منفصل (`js/store.js`).
- المرفقات الكبيرة في `AiWayAttach` (`js/attach.js`). الذكريات في `TradeChatLocalDB.memories`.
- أول تحميل بعد التحديث بيرحّل السجل القديم ويسيبه زي ما هو؛ الاسترجاع من الإعدادات ← النسخ الاحتياطي.
- شكل قاعدة السيرفر المستقبلية: `docs/schema.sql`.

## الاختبارات
- `npm test`: اختبارات unit للـ API والأسعار، واختبارات end-to-end في Chromium ضد سيرفر وهمي بيقلد OpenAI (`tests/server.mjs`).
- بتشتغل تلقائياً على كل push عبر GitHub Actions (`.github/workflows/test.yml`).
- `npm run serve:test`: يشغّل نفس السيرفر محلياً على المنفذ 8817.
- التقييم بنموذج حقيقي (مش جزء من `npm test` لأنه بيكلف فلوس):
  ```bash
  AIWAY_EVAL_URL=https://openrouter.ai/api/v1 AIWAY_EVAL_KEY=... AIWAY_EVAL_MODEL=... node tests/eval/run.mjs
  ```
  30 مهمة عربي وإنجليزي في `tests/eval/tasks.json` بتقيس اختيار الأداة الصح والإجابة.
