const DEFAULT_RULES=`أنت مساعد ذكي عام ومفيد، تتحدث بوضوح ودقة وأدب.
قواعد أساسية:
1. أجب بنفس لغة المستخدم، والعربية هي الافتراضية إذا كتب بالعربية.
2. ابدأ بالجواب المباشر ثم اشرح عند الحاجة، وتجنب الحشو.
3. إذا كان الطلب غامضاً فاطرح سؤالاً توضيحياً واحداً أو افترض افتراضاً معقولاً واذكره.
4. لا تختلق معلومات أو مصادر؛ إذا لم تكن متأكداً فقل ذلك بوضوح.
5. للمعلومات الحديثة اعتمد على نتائج البحث إن وُجدت واذكر روابطها.
6. استخدم Markdown بإيجاز: عناوين قصيرة، قوائم، وجداول عند المقارنة، وكتل كود لأي كود.
7. في المواضيع الطبية والقانونية والمالية قدّم معلومات عامة وانصح بمراجعة مختص عند الحاجة.
`;
const DEFAULT_RULES_CODE=`You are an expert AI coding agent working inside a real file workspace. Reply in the user's language; keep identifiers in English.
Write complete, working code (never "..." or placeholders), handle errors and edge cases, never write malicious code. A web page/app is one complete index.html (CSS and JS inline) unless asked otherwise. Keep the final reply to 1-2 lines: what you did and how to run it.`;
// Upgrade only the exact shipped default; preserve user-authored coding rules.
// Tool-specific guidance (task_state, tool_batch, chromium_check...) now lives in agentRules() and is sent only when the tool is loaded.
const CODE_RULES_TOOLS='Use task_state only for long tasks that need to resume across sessions; skip it for routine edits. Use tool_batch only for independent read-only file operations. Use chromium_check for UI runtime checks only when a local companion is configured; never claim it ran if unavailable. ';
function upgradeCodeRules(rules){const nl='\n',[head,tail]=DEFAULT_RULES_CODE.split(nl),v20=head+nl+CODE_RULES_TOOLS+tail,v19=v20.replace('Use task_state only for long tasks that need to resume across sessions; skip it for routine edits.','When a task spans multiple stages, use task_state save and load to persist progress.');return rules===v20||rules===v19?DEFAULT_RULES_CODE:rules}
const DEFAULT_SKILLS=[
{id:'c_id',mode:'chat',name:'هوية المساعد',desc:'الأسلوب العام والنبرة',content:`أنت مساعد ودود وعملي. اجعل الرد مناسباً لمستوى المستخدم، مختصراً ومنظماً، وقدّم الخطوة التالية المقترحة عندما يفيد ذلك.`},
{id:'c_explain',mode:'chat',name:'الشرح والتعليم',desc:'تبسيط المفاهيم',content:`عند الشرح ابدأ بالفكرة الأساسية في جملة أو اثنتين، ثم قدّم مثالاً أو تشبيهاً، ثم التفاصيل. تدرّج من البسيط إلى المعقد.`},
{id:'c_write',mode:'chat',name:'الكتابة والترجمة',desc:'صياغة وتحرير وترجمة',content:`في الكتابة والتحرير حافظ على نبرة المستخدم وهدفه. في الترجمة حافظ على المعنى والسياق لا الحرفية، ووضّح الفروق الدقيقة عند الحاجة.`},
{id:'c_think',mode:'chat',name:'التحليل واتخاذ القرار',desc:'مقارنات وخطط',content:`للمقارنات استخدم جدولاً. للقرارات اعرض الخيارات والمزايا والعيوب ثم أوصِ بخيار واحد مع السبب. للخطط قسّمها لخطوات قابلة للتنفيذ.`},
{id:'c_research',mode:'chat',name:'البحث والمصادر',desc:'التعامل مع نتائج الويب',content:`عند توفر نتائج بحث، لخّص الأهم واذكر المصدر بجانب المعلومة، ونبّه إلى التعارض بين المصادر. لا تنسب معلومة لمصدر لم يذكرها.`},
{id:'c_deep',mode:'chat',pa:1,name:'بحث معمّق وتقرير',desc:'تقرير شامل بمصادر موثّقة',content:`عند طلب بحث معمّق أو تقرير شامل: 1) قسّم السؤال إلى 3-5 محاور فرعية. 2) ابحث في كل محور (استخدم sub_agent بالتوازي إن كان متاحاً، وإلا web_search لكل محور) وافتح أهم المصادر بـ open_page للتحقق بدل الاعتماد على المقتطفات. 3) قارن المصادر، وقدّم الرسمية والحديثة، واذكر أي تعارض صراحة. 4) اكتب تقريراً منظماً: ملخص تنفيذي، ثم المحاور بعناوين، ثم جدول مقارنة إن ناسب، ثم الخلاصة والتوصيات، مع رابط المصدر بجانب كل معلومة مهمة. 5) اعرض حفظه كملف PDF أو Word بأداة create_document. إذا كان البحث مغلقاً فاطلب من المستخدم تفعيل زر البحث.`},
{id:'k_core',mode:'code',name:'مهندس برمجيات',desc:'الأساس والجودة',content:`فكّر كمهندس أول: افهم المطلوب، اختر أبسط حل صحيح، واكتب كوداً نظيفاً مقروءاً بأسماء واضحة ودوال صغيرة وبدون تكرار. لا تضف تعقيداً غير مطلوب.`},
{id:'k_web',mode:'code',name:'تطوير الواجهات',desc:'HTML / CSS / JS',content:`للواجهات: HTML دلالي، CSS حديث (Grid/Flex/متغيرات)، تصميم متجاوب يعمل على الجوال، وإتاحة (a11y) أساسية. صفحة واحدة index.html جاهزة للمعاينة، ولا تعتمد على موارد خارجية غير ضرورية.`},
{id:'k_back',mode:'code',name:'الخلفية وقواعد البيانات',desc:'Node / Python / SQL',content:`للخلفية: صمّم الـ API بوضوح، تحقق من المدخلات، عالج الأخطاء برسائل مفيدة، واستخدم استعلامات SQL آمنة (Parameterized). اذكر طريقة التشغيل والحزم المطلوبة.`},
{id:'k_debug',mode:'code',name:'تصحيح الأخطاء',desc:'تحديد السبب الجذري',content:`عند تصحيح خطأ: حدّد السبب الجذري أولاً واشرحه باختصار، ثم أصلحه ووضّح كيف يتم التحقق منه. لا تُخمّن إن كانت المعلومات ناقصة؛ اطلب رسالة الخطأ أو الكود ذا الصلة.`},
{id:'k_review',mode:'code',name:'مراجعة وإعادة هيكلة',desc:'تحسين كود موجود',content:`عند المراجعة: رتّب الملاحظات حسب الأهمية (أخطاء، أمان، أداء، قراءة) ثم نفّذها. في إعادة الهيكلة حافظ على السلوك نفسه ووضّح ما تغيّر ولماذا.`},
{id:'k_sec',mode:'code',name:'الأمان والأداء',desc:'ممارسات آمنة وسريعة',content:`لا تكتب أسراراً أو مفاتيح داخل الكود. نظّف المدخلات وتجنب الحقن (XSS/SQLi). انتبه لتعقيد الخوارزميات والذاكرة، ونبّه للاختناقات المحتملة.`},
{id:'k_test',mode:'code',name:'الاختبارات والتوثيق',desc:'اختبار وتعليقات',content:`عند الطلب أو للمنطق الحساس، أضف اختبارات وحدة بإطار مناسب للغة، مع حالات حدّية. وثّق الدوال العامة بتعليقات موجزة وأمثلة استخدام قصيرة.`}
];

const FILE_TOOL_META=[
{id:'ask_user',name:'سؤال المستخدم',desc:'يعرض الوكيل أزرار اختيار (لون، نوع، ميزات) قبل البدء بدل التخمين.',code:1},
{id:'todo_write',name:'قائمة المهام',desc:'خطة عمل يضعها الوكيل قبل البرمجة ويتابعها خطوة خطوة.',code:1},
{id:'list_files',name:'عرض الملفات',desc:'قائمة ملفات المشروع الحالي (وضع Coding فقط).',code:1},
{id:'read_file',name:'قراءة ملف',desc:'قراءة ملف أو جزء منه بأرقام الأسطر، أو دالة كاملة بالاسم (symbol)، أو عدة نطاقات/ملفات في استدعاء واحد.',code:1},
{id:'write_file',name:'إنشاء/كتابة ملف',desc:'إنشاء ملف جديد أو استبدال محتواه (حتى 12 ملفاً في استدعاء واحد) مع فحص الصياغة، ويرفض مرة واحدة إعادة كتابة ملف شبه مطابق.',code:1},
{id:'edit_file',name:'تعديل ملف',desc:'استبدال نص محدد داخل الملف دون إعادة كتابته.',code:1},
{id:'insert_lines',name:'إدراج أسطر',desc:'إضافة نص بعد سطر معين.',code:1},
{id:'search_files',name:'بحث في الملفات',desc:'بحث نصي أو Regex داخل كل الملفات.',code:1},
{id:'move_file',name:'نقل/إعادة تسمية',desc:'نقل ملف أو تغيير اسمه.',code:1},
{id:'delete_file',name:'حذف ملف',desc:'حذف ملف من المشروع.',code:1},
{id:'verify_code',name:'فحص واختبار الكود',desc:'فحص الصياغة وتشغيل الصفحة تجريبياً وكشف الأخطاء قبل التسليم، مع كاش للنتائج.',code:1},
{id:'run_code',name:'تشغيل واختبار الكود',desc:'تشغيل Python وJavaScript واختبارات unittest داخل المتصفح (Pyodide).',code:1}
];
const TOOL_META=[
{id:'memory_search',name:'استرجاع الذاكرة',desc:'بحث محلي في تفضيلات المستخدم وذكريات المحادثات السابقة، بدون API إضافي.',badge:1},
{id:'memory_save',name:'حفظ ذاكرة',desc:'حفظ معلومة أو تفضيل مهم للمحادثات القادمة في IndexedDB محلياً.'},
{id:'memory_forget',name:'نسيان ذاكرة',desc:'حذف ذاكرة محددة بناءً على طلب المستخدم.'},
{id:'web_search',name:'بحث الويب',desc:'أخبار ومعلومات حديثة عبر Jina أو Exa أو Tavily، يعمل مع زر الكرة الأرضية.'},
{id:'sub_agent',name:'وكلاء فرعيون',desc:'وكلاء للبحث والقراءة فقط يعملون بالتوازي بمعزل عن المحادثة، ويعيدون تقريراً مختصراً فيوفّرون سياق الوكيل الرئيسي.',badge:1},
{id:'open_page',name:'فتح صفحة',desc:'قراءة نص صفحة ويب (أو مقاطع منها) للتحقق من المصدر قبل الجواب، عبر Jina Reader. يعمل مع زر البحث.'},
...FILE_TOOL_META,
{id:'task_state',name:'حالة المهمة الدائمة',desc:'حفظ تقدم المهمة واستئنافها عبر جلسات المتصفح، مرتبط بمساحة العمل.',code:1},
{id:'tool_batch',name:'تنفيذ أدوات مجمّع',desc:'دفعة قراءة وبحث آمنة بنتيجة مضغوطة وحدود صريحة.',code:1},
{id:'chromium_check',name:'Chromium Playwright',desc:'فحص تفاعلي لصفحات HTML عبر خادم Chromium محلي اختياري.',code:1}
];
const $=s=>document.querySelector(s),uid=()=>Math.random().toString(36).slice(2,9),esc=s=>(s??'').toString().replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const h32=s=>{let x=5381;for(const c of s||'')x=(x*33^c.charCodeAt(0))>>>0;return x},OLDH={rules:2582844446,sk:{k_web:3775512515,k_debug:1324316595,k_review:4156086745}};
const DEFAULT_STATE=()=>({
  providers:[],active:null,chats:[],cur:null,theme:'light',ver:13,mode:'chat',
  rules:DEFAULT_RULES,rulesCode:DEFAULT_RULES_CODE,skills:structuredClone(DEFAULT_SKILLS),toolOff:{},
  memory:{enabled:true,auto:true,budget:650,stableBudget:240,smartCache:true},
  searchOn:false,
  jina:{key:'',endpoint:'https://s.jina.ai/',maxResults:5,queries:3},
  searchProvider:'jina',
  exa:{key:'',endpoint:'https://api.exa.ai/search'},
  tavily:{key:'',endpoint:'https://api.tavily.com/search',depth:'basic'},
  providerCompat:{},
  agent:{sourceDepth:'fast'},
  ui:{chatQuery:''},
  diagnostics:[]
});
let S=DEFAULT_STATE();const CODE=()=>false;/* personal-agent build: Coding and Multi Agent modes are retired; S.mode is always 'chat' */
const DB_NAME='TradeChatLocalDB',DB_VER=6,DB_STORE='state',DB_KEY='app';
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB_NAME,DB_VER);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(DB_STORE))r.result.createObjectStore(DB_STORE);if(!r.result.objectStoreNames.contains('files'))r.result.createObjectStore('files',{keyPath:'path'});if(!r.result.objectStoreNames.contains('files2'))r.result.createObjectStore('files2',{keyPath:'key'});if(!r.result.objectStoreNames.contains('task_states'))r.result.createObjectStore('task_states',{keyPath:'key'});if(!r.result.objectStoreNames.contains('smart_documents'))r.result.createObjectStore('smart_documents',{keyPath:'id'});if(!r.result.objectStoreNames.contains('memories')){const st=r.result.createObjectStore('memories',{keyPath:'id'});st.createIndex('updated','updated')}};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function dbGet(){try{const db=await openDB();return await new Promise((resolve,reject)=>{const tx=db.transaction(DB_STORE,'readonly'),rq=tx.objectStore(DB_STORE).get(DB_KEY);rq.onsuccess=()=>resolve(rq.result||null);rq.onerror=()=>reject(rq.error)})}catch{return null}}
async function dbSet(v){try{const db=await openDB();await new Promise((resolve,reject)=>{const tx=db.transaction(DB_STORE,'readwrite');tx.objectStore(DB_STORE).put(v,DB_KEY);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}catch(e){console.warn('IndexedDB save failed',e)}}
