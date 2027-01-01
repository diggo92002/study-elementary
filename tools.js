// 三站共用：搜尋、每天 10 分鐘、先考再讀、模擬考、書頁模式的頁面。紀錄只存在這台裝置。
// site 要提供：prefix（國小／國中／高中）、units()（全部單元）、mine(單元)（選填：每天 10 分鐘只從這些單元出新題）、terms（選填：true 時每天 10 分鐘可以選學期）、stage()、go(單元)
const Tools = (() => {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const btn = (text, cls, fn) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const today = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
  let site, daily, box, results;

  const style = el('style');
  style.textContent = `.find{width:100%;font:inherit;font-size:16px;padding:11px;margin-top:14px;border-radius:12px;border:1px solid #146c55;background:#fff;color:#17332b}
.jump{display:block;width:100%;text-align:left;margin-top:8px;background:#fff;color:#146c55;border:1px solid #146c55}
.jump small{display:block}
.test{background:#fff;border:2px solid #146c55;border-radius:12px;padding:10px 12px;margin-top:8px}
.test>button:not(.jump){width:100%}.test>p{margin:6px 0}
.mix{width:100%;border-collapse:collapse;margin-top:8px;background:#fff}
.mix th,.mix td{border:1px solid #d5e6df;padding:8px;text-align:left;vertical-align:top;width:50%}.mix th{background:#e8f1ff;color:#1f4f99}`;
  document.head.append(style);

  // 單元的選擇題 [{key, unit, q, a, others, why}]
  const questions = u => {
    const n = NOTES[u.key];
    return (n?.questions || []).map(([q, a], i) => ({u, q, a, why: n.reasons?.[i]})).filter(x => x.a?.includes(' || '));
  };
  const card = (x, from, answered) => {
    const [a, ...others] = x.a.split(' || ');
    return Quiz.item({id: `${site.prefix}/${x.u.key}|${x.q}`, q: x.q, a, others, why: x.why, bare: true, from}, answered);
  };

  // 從一組單元出一份考卷，做完列出要加強的單元
  function exam(units, title, count, target){
    const byUnit = Quiz.shuffle(units.map(u => Quiz.shuffle(questions(u))).filter(l => l.length)), picked = [];
    for (let i = 0; picked.length < count && byUnit.some(l => l[i]); i++) for (const l of byUnit) if (l[i] && picked.length < count) picked.push(l[i]);
    target.textContent = '';
    target.append(el('b', '', title), el('p', '', `隨機抽 ${picked.length} 題，做完會列出要先讀的單元。答錯的題目會收進錯題本。`));
    const missed = new Map(), result = el('div'); let done = 0, right = 0;
    picked.forEach((x, i) => target.append(card(x, `第 ${i + 1} 題｜${x.u.unit}`, ok => {
      done++; right += ok; if (!ok) missed.set(x.u, (missed.get(x.u) || 0) + 1);
      if (done < picked.length) return;
      result.className = 'key';
      result.append(el('b', '', `${right >= picked.length * .8 ? '🏅' : '⭐'} 答對 ${right}／${picked.length} 題`));
      if (missed.size) result.append(el('p', '', '先讀這幾個單元：'));
      for (const [u, n] of [...missed].sort((p, q) => q[1] - p[1])) result.append(btn(`📖 ${u.unit}（錯 ${n} 題）`, 'jump', () => site.go(u)));
      result.append(btn('再做一次（換題目）', 'jump', () => exam(units, title, count, target)));
    })));
    target.append(result); target.scrollIntoView({block: 'start'});
  }
  // 放在科目頁最上面的按鈕
  function examButton(units, label, title, count){
    const t = el('div', 'test'); t.append(btn(label, '', () => exam(units, title, count, t))); return t;
  }

  function page(title){
    document.getElementById('list').hidden = true; document.getElementById('detail').hidden = false;
    document.getElementById('name').textContent = title;
    const b = document.getElementById('units'); b.textContent = ''; scrollTo(0, 0); return b;
  }

  // 每天 10 分鐘：最多 5 題到期錯題，其餘補新題到 10 題；同一天、同一年級、同一學期選項題目固定
  // 選的學期：''（全部）、'上'、'下'；三種各記各的進度，切換不會弄丟已經做的
  const termKey = () => `study-daily-term-${site.prefix}`;
  const term = () => { const t = site.terms ? load(termKey(), '') : ''; return ['上', '下'].includes(t) ? t : ''; };
  const termName = () => term() ? `${term()}學期` : '';
  function dailyState(){
    const k = `study-daily-${site.prefix}${term() && `-${term()}`}`, s = load(k, null), stage = site.stage();
    return {k, s: s && s.day === today() && s.stage === stage ? s : {day: today(), stage, ids: null, done: {}}};
  }
  function paintDaily(){
    if (!daily) return;
    const {s} = dailyState(), n = Object.keys(s.done).length;
    const name = termName() && `（${termName()}）`;
    daily.textContent = s.ids && n >= s.ids.length ? `✅ 今天的 10 分鐘做完了${name}` : `⏱️ 每天 10 分鐘${name}${n ? `（已做 ${n}／${s.ids.length}）` : '：10 題'}`;
  }
  function openDaily(){
    const {k, s} = dailyState(), all = new Map();
    for (const u of site.units().filter(u => u.stage === s.stage && (!term() || u.term === term()))) for (const x of questions(u)) all.set(`${u.key}|${x.q}`, x);
    if (!s.ids){
      const cut = site.prefix.length + 1;
      const due = Quiz.due().map(id => id.slice(cut)).filter(id => all.has(id)).slice(0, 5);
      const fresh = Quiz.shuffle([...all.keys()].filter(id => !due.includes(id) && (!site.mine || site.mine(all.get(id).u)))).slice(0, 10 - due.length);
      s.ids = [...due, ...fresh]; s.due = due.length; save(k, s);
    }
    const b = page(`每天 10 分鐘｜${s.stage}`);
    if (site.terms){
      const bar = el('div', 'ed');
      for (const [t, name] of [['', '全部'], ['上', '上學期'], ['下', '下學期']]){
        const c = btn(name, '', () => { save(termKey(), t); paintDaily(); openDaily(); });
        c.setAttribute('aria-pressed', t === term()); bar.append(c);
      }
      b.append(bar);
    }
    b.append(el('p', '', `今天有 ${s.due || 0} 題到期的錯題，其他是${s.stage}${termName()}各科的題目。`));
    s.ids.forEach((id, i) => {
      const x = all.get(id); if (!x) return;
      const from = `第 ${i + 1} 題｜${x.u.subject.replace(/^\S+ /, '')}｜${x.u.unit}`;
      if (id in s.done){ const p = el('div', 'q', `${s.done[id] ? '✅' : '❌'} ${from}`); b.append(p); return; }
      b.append(card(x, from, ok => { s.done[id] = ok ? 1 : 0; save(k, s); paintDaily(); if (Object.keys(s.done).length >= s.ids.length) b.append(el('p', 'score', `🎉 今天完成了，答對 ${Object.values(s.done).filter(Boolean).length}／${s.ids.length} 題。明天會換新題目。`)); }));
    });
  }

  function search(text){
    results.textContent = '';
    const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return;
    const hits = [];
    for (const u of site.units()){
      const n = NOTES[u.key]; if (!n) continue;
      const name = u.unit.toLowerCase(), lines = [...n.points, ...n.details, ...(n.words || []).map(w => w.join(' ')), ...(n.vocab || []).map(w => w.join(' ')), ...n.examples.map(x => x.title), ...n.questions.map(q => q[0])];
      const full = `${name} ${u.subject} ${u.stage} ${lines.join(' ')}`.toLowerCase();
      if (!words.every(w => full.includes(w))) continue;
      const line = lines.find(l => words.some(w => l.toLowerCase().includes(w))) || '';
      hits.push({u, line, rank: (words.every(w => name.includes(w)) ? 0 : 2) + (u.stage === site.stage() ? 0 : 1)});
    }
    hits.sort((a, b) => a.rank - b.rank);
    results.append(el('p', '', hits.length ? `找到 ${hits.length} 個單元${hits.length > 30 ? '，先列 30 個' : ''}` : '找不到。換短一點的關鍵字試試看。'));
    for (const {u, line} of hits.slice(0, 30)){
      const b = btn(u.unit, 'jump', () => site.go(u));
      b.append(el('small', '', `${u.stage}｜${u.subject}${u.ed ? `｜${u.ed}版` : ''}`), el('small', '', line.length > 46 ? line.slice(0, 46) + '…' : line));
      results.append(b);
    }
  }

  // 打開某單元並捲到那裡（科目頁已經畫好之後呼叫）
  function reveal(key){
    const li = [...document.querySelectorAll('#units li')].find(x => x.dataset.key === key); if (!li) return;
    const d = li.querySelector('details'); if (d) d.open = true;
    li.scrollIntoView({block: 'start'});
  }

  // 容易搞混對照表：MIX = [[科目, 甲, 乙, 甲的說明, 乙的說明, 小提醒]]
  function openMix(){
    const b = page('容易搞混對照'); let subject = '';
    for (const [s, x, y, dx, dy, tip] of MIX){
      if (s !== subject) b.append(el('h3', '', subject = s));
      const t = el('table', 'mix'), h = el('tr'), r = el('tr');
      h.append(el('th', '', x), el('th', '', y)); r.append(el('td', '', dx), el('td', '', dy)); t.append(h, r); b.append(t);
      if (tip) b.append(el('p', '', '💡 ' + tip));
    }
  }

  // 書頁模式用：把清單裡的講解方塊拆成一頁一頁（國中、高中）
  function bookParts(key, addNote){
    const n = NOTES[key]; if (!n?.points.length) return [];
    let kids;
    const all = () => { if (!kids){ const li = el('li'); addNote(li, key); kids = [...li.querySelector('details').children].slice(1); } return kids; };
    const is = (k, c) => k.classList.contains(c);
    const wrap = pick => () => { const d = el('div'); d.append(...pick(all())); return d; };
    const parts = [['重點', wrap(ks => ks.slice(0, 1 + (n.details.length ? n.details.length + 1 : 0)))]];
    if (n.figs?.length) parts.push(['圖解', wrap(ks => ks.filter(k => is(k, 'fig')))]);
    const tx = [n.vocab?.length && '單字', n.text?.length && '原文', n.words?.length && '字詞', n.reading?.length && '閱讀短文'].filter(Boolean);
    tx.forEach((name, i) => parts.push([name, wrap(ks => [ks.filter(k => is(k, 'tx'))[i]])]));
    n.examples.forEach((x, i) => parts.push([`例題 ${i + 1}`, wrap(ks => [ks.filter(k => is(k, 'eg'))[i]])]));
    if (n.questions.length) parts.push(['練習', wrap(ks => [ks.at(-1)])]);
    return parts;
  }

  function mount(s){
    site = s; box = document.getElementById('subjects');
    const input = el('input', 'find'); input.type = 'search'; input.placeholder = '🔍 搜尋單元、重點、題目'; input.setAttribute('aria-label', '搜尋');
    results = el('div'); let timer;
    input.oninput = () => { clearTimeout(timer); timer = setTimeout(() => search(input.value), 200); };
    box.before(input, results);
    daily = btn('', 'tool', openDaily); daily.style.marginRight = '8px'; box.after(daily);
    if (typeof MIX !== 'undefined'){ const m = btn('🔀 容易搞混對照', 'tool', openMix); m.style.marginRight = '8px'; daily.after(m); }
    paintDaily();
  }
  return {mount, reveal, examButton, bookParts, refresh: paintDaily};
})();
