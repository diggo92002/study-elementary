// 三站共用題庫：選擇題作答、計分、錯題本。紀錄只存在這台裝置的瀏覽器。
// 題目格式：「? 題目 => 正解 || 錯1 || 錯2 || 錯3」；沒有錯誤選項的題目照舊「看答案」。
// 錯題自動複習：答錯後隔 1 天再出；到期後答對一次隔 3 天、再對一次隔 7 天，第三次答對才移出錯題本。
const Quiz = (() => {
  const KEY = 'study-wrong';
  const DAY = 864e5, GAPS = [1, 3, 7];
  let wrong = {}, site = '', button;
  try { wrong = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(wrong)); } catch {} };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const shuffle = list => { for (let i = list.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
  const mine = () => Object.entries(wrong).filter(([id]) => id.startsWith(site));
  // 到期時間取當天 0 點（台灣時間），讓「隔 1 天」是明天整天都算到期
  const dayStart = t => { const d = new Date(t + 8 * 36e5); d.setUTCHours(0, 0, 0, 0); return d.getTime() - 8 * 36e5; };
  const isDue = d => !d.due || d.due <= Date.now();
  const dateText = t => new Date(t).toLocaleDateString('zh-TW', {timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric'});

  const style = el('style');
  style.textContent = '.choice{display:block;width:100%;text-align:left;margin-top:6px;padding:9px 10px;border:1px solid #cfded9;border-radius:8px;background:#fff;color:inherit;font:inherit;cursor:pointer}'
    + '.choice:disabled{cursor:default;color:#333}.choice.ok{background:#dcf3e3;border-color:#2e8b57;font-weight:700}.choice.no{background:#fde4e4;border-color:#c0392b}'
    + '.score{margin-top:10px;font-weight:700}.tool{margin-top:10px;padding:8px 14px;border:0;border-radius:8px;background:#146c5a;color:#fff;font:inherit;cursor:pointer}'
    + '.from{color:#667;font-size:.85em}';
  document.head.append(style);

  // 答題後更新錯題紀錄，回傳要顯示的一句話
  function record(d, ok){
    const old = wrong[d.id];
    if (!ok){
      wrong[d.id] = {q: d.q, a: d.a, others: d.others, why: d.why, n: (old?.n || 0) + 1, ok: 0, due: dayStart(Date.now()) + GAPS[0] * DAY};
      return `❌ 答錯了，已收進錯題本，${dateText(wrong[d.id].due)}會再出一次`;
    }
    if (!old) return '✅ 答對了';
    if (!isDue(old)) return `✅ 答對了（這題排在 ${dateText(old.due)} 複習，到時候答對才算數）`;
    const streak = (old.ok || 0) + 1;
    if (streak >= GAPS.length){ delete wrong[d.id]; return '✅ 答對了，這題已經連續答對三次，移出錯題本'; }
    old.ok = streak; old.due = dayStart(Date.now()) + GAPS[streak] * DAY;
    return `✅ 答對了（第 ${streak} 次），${dateText(old.due)}再複習一次`;
  }

  function item(d, answered){
    const q = el('div', 'q');
    if (d.from) q.append(el('div', 'from', d.from));
    q.append(el('div', '', (d.bare || /^第 \d+ 題/.test(d.q) ? d.q : '練習：' + d.q)));
    const why = d.why ? el('div', '', '💡 為什麼：' + d.why) : null;
    if (!d.others.length){
      const a = el('details');
      a.append(el('summary', '', '看答案和原因'), el('div', '', d.a));
      if (why) a.append(why);
      q.append(a); return q;
    }
    const result = el('div');
    const buttons = (/^[A-D]$/.test(d.a) ? [d.a, ...d.others].sort() : shuffle([d.a, ...d.others])).map(text => {
      const b = el('button', 'choice', text); b.type = 'button';
      b.onclick = () => {
        const ok = text === d.a;
        for (const x of buttons){ x.disabled = true; if (x.textContent === d.a) x.classList.add('ok'); }
        if (!ok) b.classList.add('no');
        result.textContent = record(d, ok);
        save(); refresh();
        if (why) result.append(why);
        answered?.(ok);
      };
      return b;
    });
    q.append(...buttons, result);
    return q;
  }

  // 掌握度：一個單元做完全部選擇題、答對八成以上，記為「已學會」（只存這台裝置）
  const MKEY = 'study-mastery';
  let mastery = {};
  try { mastery = JSON.parse(localStorage.getItem(MKEY)) || {}; } catch {}
  const mastered = key => mastery[key] >= 0.8;

  // 一個單元的題目＋得分＋重做
  function unit(box, key, questions, reasons){
    const wrap = el('div');
    const draw = () => {
      wrap.textContent = '';
      let done = 0, right = 0;
      const total = questions.filter(([, a]) => a.includes(' || ')).length;
      const score = el('div', 'score'), badge = el('div', 'score');
      const paint = () => {
        score.textContent = `得分：答對 ${right}／已答 ${done}（共 ${total} 題選擇題）`;
        if (done < total) return;
        const r = right / total;
        if (r > (mastery[key] || 0)){ mastery[key] = r; try { localStorage.setItem(MKEY, JSON.stringify(mastery)); } catch {} }
        badge.textContent = r >= 0.8 ? `🏅 答對 ${Math.round(r * 100)}%，這個單元算學會了！` : `答對 ${Math.round(r * 100)}%，還沒到八成。先看上面的講解和例題，再按「重做本單元」。`;
      };
      questions.forEach(([q, answer], i) => {
        const [a, ...others] = answer.split(' || ');
        wrap.append(item({id: `${key}|${q}`, q, a, others, why: reasons?.[i]}, ok => { done++; right += ok; paint(); }));
      });
      if (!total) return;
      const again = el('button', 'tool', '重做本單元'); again.type = 'button'; again.onclick = draw;
      paint(); wrap.append(score, badge, again);
    };
    draw(); box.append(wrap);
  }

  function refresh(){
    if (!button) return;
    const list = mine(), due = list.filter(([, d]) => isDue(d)).length;
    button.textContent = due ? `📕 錯題本：今天要複習 ${due} 題（共 ${list.length} 題）` : `📕 錯題本（${list.length} 題）`;
  }

  function open(){
    document.getElementById('list').hidden = true;
    document.getElementById('detail').hidden = false;
    document.getElementById('name').textContent = '錯題本';
    const box = document.getElementById('units'); box.textContent = '';
    const list = mine();
    if (!list.length){ box.append(el('p', '', '目前沒有錯題。')); scrollTo(0, 0); return; }
    box.append(el('p', '', '答錯的題目隔 1 天再出；到期後答對一次隔 3 天、再對一次隔 7 天，連續答對三次才移出。紀錄只存在這台裝置。'));
    const label = d => `${'｜'}錯過 ${d.n || 1} 次${d.ok ? `，已連續答對 ${d.ok} 次` : ''}`;
    const due = list.filter(([, d]) => isDue(d)).sort((x, y) => (y[1].n || 1) - (x[1].n || 1));
    const later = list.filter(([, d]) => !isDue(d)).sort((x, y) => x[1].due - y[1].due);
    box.append(el('h3', '', `今天要複習（${due.length} 題）`));
    if (!due.length) box.append(el('p', '', '今天沒有要複習的題目。'));
    for (const [id, d] of due) box.append(item({...d, id, from: id.split('|')[0].split('/').join('｜') + label(d)}));
    if (later.length){
      const more = el('details');
      more.append(el('summary', '', `還沒到複習時間（${later.length} 題）`), el('p', '', '可以先看看，但現在答對不算，要到標示的日期再答對才算一次。'));
      for (const [id, d] of later) more.append(item({...d, id, from: `${dateText(d.due)}複習｜` + id.split('|')[0].split('/').join('｜') + label(d)}));
      box.append(more);
    }
    scrollTo(0, 0);
  }

  // prefix：國中、國小、高中。三站同一個網域，靠開頭分開
  function mount(prefix){
    site = prefix;
    button = el('button', 'tool'); button.type = 'button'; button.onclick = open;
    document.getElementById('subjects').after(button);
    refresh();
  }
  const due = () => mine().filter(([, d]) => isDue(d)).sort((x, y) => (y[1].n || 1) - (x[1].n || 1)).map(([id]) => id);
  return {unit, item, mount, refresh, shuffle, mastered, due};
})();
