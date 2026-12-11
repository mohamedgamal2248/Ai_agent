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
