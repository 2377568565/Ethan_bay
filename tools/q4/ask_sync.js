// 提问区同步：把中转站（ntfy）里的新消息验签、检查后写进 data/ask.json，并导出 data/ask.csv（可用 Excel 打开）。
// 由 .github/workflows/ask-sync.yml 定时运行；也可以本地运行：node tools/q4/ask_sync.js
const fs = require('fs'), path = require('path');
const { Q4Ask } = require('./ask_core.js');

const ROOT = path.join(__dirname, '..', '..');
const DATA = path.join(ROOT, 'data', 'ask.json');
const ADMINS = path.join(ROOT, 'data', 'ask-admins.json');
const VAULT = path.join(ROOT, 'data', 'vault.json');   // 账号同步的加密数据单独放，平时打开网页的人不用下载
const OUT = name => path.join(ROOT, 'data', name);
const TOPIC = process.env.Q4_TOPIC;
const RELAYS = (process.env.Q4_RELAYS || process.env.Q4_RELAY || 'https://ntfy.envs.net,https://ntfy.tedomum.fr')
  .split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean);
const ORIGIN = 'https://dawnlight.abrdns.com';

function readJSON(f, d) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }
async function fetchText(url) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text(); }
    catch (e) { if (i >= 3) throw e; await new Promise(ok => setTimeout(ok, 4000 * (i + 1))); }
  }
}
// 换成自己计数之前，访问人次记在不蒜子（busuanzi）上：第一次同步时取它的数字当起点，之后就不再用它
async function busuanziPV() {
  for (let i = 0; i < 3; i++) {
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
      const r = await fetch('https://busuanzi.ibruce.info/busuanzi?jsonpCallback=BusuanziCallback_1', { signal: ctl.signal,
        headers: { Referer: 'https://dawnlight.abrdns.com/', 'User-Agent': 'Mozilla/5.0' } });
      clearTimeout(t);
      const m = /"site_pv":(\d+)/.exec(await r.text());
      if (m) return +m[1];
    } catch (e) { /* 再试一次 */ }
  }
  return 0;
}
function csvCell(v) { v = String(v == null ? '' : v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
function fmt(ms) {
  const d = new Date(ms + 8 * 3600e3);   // 北京时间
  return d.toISOString().slice(0, 16).replace('T', ' ');
}
function csv(rows) { return '\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n'; }
const votes = (S, id) => (S.votes[id] || []).length;
function askCSV(S) {
  const rows = [['时间（北京）', '类型', '称呼', '地区', '内容', '回复的问题', '想知道人数', '置顶', '身份码']];
  for (const q of S.questions.slice().sort((a, b) => a.ts - b.ts)) {
    rows.push([fmt(q.ts), '问题', q.name, q.loc, q.text, '', votes(S, q.id), q.pin ? '是' : '', q.uid]);
    for (const r of S.replies.filter(r => r.qid === q.id).sort((a, b) => a.ts - b.ts))
      rows.push([fmt(r.ts), r.admin ? '管理员回答' : '回复', r.name, r.loc, r.text, q.text.slice(0, 30), '', '', r.uid]);
  }
  return csv(rows);
}
const DAYN = { sab: '安息日下午', sun: '星期日', mon: '星期一', tue: '星期二', wed: '星期三', thu: '星期四', fri: '星期五', sum: '安息日课堂' };
function dayName(k) { const m = /^(q\d{3})?l(\d+)-(\w+)/.exec(k); return m ? `${m[1] ? '[' + m[1].toUpperCase() + '] ' : ''}第${m[2]}课 ${DAYN[m[3]] || m[3]}` : k; }
function discussCSV(S) {
  const rows = [['时间（北京）', '课 / 日', '题号', '称呼', '地区', '回答', '有帮助人数', '身份码']];
  for (const a of S.answers.slice().sort((x, y) => x.k.localeCompare(y.k, 'en', { numeric: true }) || x.ts - y.ts))
    rows.push([fmt(a.ts), dayName(a.k), a.k.split('-').pop(), a.name, a.loc, a.text, votes(S, a.id), a.uid]);
  return csv(rows);
}
function checkinsCSV(S) {
  const rows = [['课 / 日', '读完打卡人数']];
  for (const k of Object.keys(S.checks).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) rows.push([dayName(k), S.checks[k].length]);
  return csv(rows);
}

(async () => {
  if (!TOPIC) throw new Error('Q4_TOPIC 没有设置');
  const S = Q4Ask.norm(readJSON(DATA, {}));
  S.vault = (readJSON(VAULT, {}) || {}).vault || {};
  const before = JSON.stringify(S);
  S.admins = readJSON(ADMINS, []).filter(u => /^[0-9a-f]{32}$/.test(u));
  const since = S.last ? Math.max(0, S.last - 120) : 'all';
  const msgs = [], okRelays = [], badRelays = [];
  for (const relay of RELAYS) {
    try {
      const txt = await fetchText(`${relay}/${TOPIC}/json?poll=1&since=${since}`);
      const part = txt.split('\n').map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
      msgs.push(...part);
      okRelays.push(`${relay}(${part.length})`);
    } catch (e) {
      badRelays.push(`${relay}: ${e.message || e}`);
      console.log(`::warning::中转站拉取失败 ${relay}: ${e.message || e}`);
    }
  }
  if (!okRelays.length) throw new Error(`全部中转站均不可用：${badRelays.join('；')}`);
  console.log(`中转站状态：正常 ${okRelays.join('、')}` + (badRelays.length ? `；异常 ${badRelays.join('；')}` : ''));
  // 防静默断流主动探测：若超过 24 小时没有任何新消息（或手动传 --probe），模拟浏览器带 Origin 发 POST 自检
  const needProbe = process.argv.includes('--probe') || (!process.env.Q4_RELAY && !process.env.Q4_RELAYS && S.last && Date.now() / 1000 - S.last > 24 * 3600);
  let probeFail = false;
  if (needProbe) {
    const tmp = 'q4probe-' + Math.random().toString(36).slice(2, 10), probeOk = [], probeBad = [];
    for (const relay of RELAYS) {
      try {
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
        const r = await fetch(`${relay}/${tmp}`, { method: 'POST', signal: ctl.signal, headers: { Origin: ORIGIN }, body: JSON.stringify({ h: 1, id: 'h_probe000000' }) });
        clearTimeout(t);
        const acao = r.headers.get('access-control-allow-origin') || '';
        if (r.ok && (acao === '*' || acao === ORIGIN)) probeOk.push(relay);
        else probeBad.push(`${relay}: HTTP ${r.status} ACAO=${acao || '缺失'}`);
      } catch (e) { probeBad.push(`${relay}: ${e.message || e}`); }
    }
    console.log(`浏览器跨域 POST 自检：通过 ${probeOk.length}/${RELAYS.length}` + (probeBad.length ? `；失败 ${probeBad.join('；')}` : ''));
    if (probeBad.length) console.log(`::warning::中转站浏览器 POST 自检异常：${probeBad.join('；')}`);
    if (!probeOk.length) probeFail = true;
  }
  const out = await Q4Ask.merge(S, msgs);
  if (!S.hits0 && !process.env.Q4_RELAY) {
    const pv = await busuanziPV();
    S.hits0 = pv || 368;   // 取不到时用 2026-10-01 查到的 368
    console.log(`访问人次起点${pv ? '（不蒜子）' : '（不蒜子没有回应，用已知的数字）'}：${S.hits0}`);
  }
  const cut = Math.floor(Date.now() / 1000) - 2 * 86400;   // 两天前的消息编号不用再记
  for (const k of Object.keys(S.seen)) if (S.seen[k] < cut) delete S.seen[k];
  console.log(`中转站消息 ${msgs.length} 条，新处理 ${out.length} 条：` + (out.map(o => o.why || 'ok').join(', ') || '无'));
  // 表格每次都按当前存档重新导出，内容没变就不动文件（表格格式升级后也会自动补上）
  const sheets = { 'ask.csv': askCSV(S), 'discuss.csv': discussCSV(S), 'checkins.csv': checkinsCSV(S) };
  const stale = Object.keys(sheets).filter(f => { try { return fs.readFileSync(OUT(f), 'utf8') !== sheets[f]; } catch (e) { return true; } });
  if (JSON.stringify(S) === before && fs.existsSync(DATA) && !stale.length) {
    console.log('没有变化');
    if (probeFail) throw new Error('所有中转站均拒绝浏览器跨域 POST，请尽快切换备用中转站');
    return;
  }
  // 只有访问人次变了：攒着，离上次保存不到 4 小时就先不写（每写一次网站就重新发布一次，读者的手机要把整个网站重新下载一遍）。
  // 不会少算：下次从上次保存的位置重新读中转站（保留 12 小时），同样的消息会再算进来。
  const B = JSON.parse(before), vol = o => { const { hits, seen, last, updated, ...rest } = o; return JSON.stringify(rest); };
  if (fs.existsSync(DATA) && !stale.length && vol(S) === vol(B) && B.last && Date.now() / 1000 - B.last < 4 * 3600) {
    console.log(`只有访问人次变化（+${S.hits - B.hits}），离上次保存不到 4 小时，先不保存`);
    if (probeFail) throw new Error('所有中转站均拒绝浏览器跨域 POST，请尽快切换备用中转站');
    return;
  }
  fs.mkdirSync(path.dirname(DATA), { recursive: true });
  if (JSON.stringify(S) !== before || !fs.existsSync(DATA)) {
    S.updated = Math.floor(Date.now() / 1000);
    const { vault, ...pub } = S;
    fs.writeFileSync(DATA, JSON.stringify(pub));
    fs.writeFileSync(VAULT, JSON.stringify({ updated: S.updated, vault }));
  }
  for (const f of stale) fs.writeFileSync(OUT(f), sheets[f]);
  console.log(`已写入：问题 ${S.questions.length} 个，回复 ${S.replies.length} 条，讨论回答 ${S.answers.length} 条，打卡 ${Object.values(S.checks).reduce((n, a) => n + a.length, 0)} 次，账号 ${Object.keys(S.accounts).length} 个，访问 ${(S.hits0 || 0) + S.hits} 人次` + (stale.length ? `；更新表格 ${stale.join('、')}` : ''));
  if (probeFail) throw new Error('所有中转站均拒绝浏览器跨域 POST，请尽快切换备用中转站');
})().catch(e => { console.error(e); process.exit(1); });
