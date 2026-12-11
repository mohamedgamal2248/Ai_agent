# AiWay (ai-agent)

واجهة محادثة عربية (`index.html`) مع أدوات تنفيذ سحابية عبر Vercel Sandbox (`api/sandbox.js`).

## Environment variables

- `AIWAY_SANDBOX_SECRET`: مفتاح لا يقل عن 24 حرفاً، ويُدخل نفس المفتاح في إعدادات التطبيق ← الأدوات.

الـ API بيتصل بـ Vercel Sandbox عن طريق OIDC تلقائياً داخل Vercel، فمش محتاج `VERCEL_TOKEN`.
