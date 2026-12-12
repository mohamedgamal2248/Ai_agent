/* ===== AiWay price list: the single place for every price the app uses =====
   Token prices are USD per 1M tokens: [input, output, cached input].
   When a provider reports the real cost of a request (OpenRouter usage.cost), that number wins over these.
   Users can override any model's price in Settings → cost.
   Update `checked` and the source line whenever a price changes. */
const PRICING={
  checked:'2026-12-12',
  tokens:{
    // OpenAI, Google, Anthropic: reference list prices (source: each provider's public pricing page; not re-verified here)
    'gpt-5.5':[5,30,.5],'gpt-5.4':[2.5,15,.25],'gpt-5.4-mini':[.75,4.5,.075],'gpt-5.2':[1.75,14,.175],
    'gemini-2.5-pro':[1.25,10,.125],'gemini-2.5-flash':[.30,2.5,.03],'gemini-2.5-flash-lite':[.10,.40,.01],
    'claude-opus-5-5':[4,20,.2],'claude-sonnet-5-5':[2,10,.1],
    // Meta Muse (source: dev.meta.ai pricing as reported in Dec 2026)
    'muse-wonder-1.0':[4,20,.2],'muse-wonder':[4,20,.2],
    'muse-spark-1.3':[1.25,4.25,.15],'muse-spark-1.2':[1.25,4.25,.15],'muse-spark-1.1':[1.25,4.25,.15],'muse-spark':[1.25,4.25,.15],
    'muse-spark-1.3-contributor':[.1,.2,.002],
    'muse-ember-1.0':[.1,.5,.004],'muse-ember':[.1,.5,.004],'muse-ember-1.1':[.1,.5,.004],
  },
  // Free promotions: the model costs nothing through the named provider until the given time (UTC).
  free:[{model:'muse-ember-1.1',provider:'meta',until:'2026-12-16T07:59:59Z',label:'مجاني حتى 15 ديسمبر'}],
  // Meta web search grounding: $2.50 per 1,000 queries (dev.meta.ai, Dec 2026)
  metaSearchPerQuery:.0025,
  // Meta Muse Image: per image (third-party sources; Meta's own page was not reachable to confirm)
  museImagePerImage:.01,
  // Muse Ember bills the whole request at 3x when input passes 200K tokens (dev.meta.ai, Dec 2026)
  emberLongContext:{over:200000,times:3},
};

/* Returns the active free promotion for a model, or null. `now` is a timestamp, so tests can pass any date. */
function pricingFree(model,providerIsMeta,now=Date.now()){
  const m=String(model||'').toLowerCase().split('/').pop();
  return PRICING.free.find(f=>f.model===m&&(f.provider!=='meta'||providerIsMeta)&&now<Date.parse(f.until))||null}
