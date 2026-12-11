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
