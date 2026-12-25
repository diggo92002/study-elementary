// 三站共用題庫：選擇題作答、計分、錯題本。紀錄只存在這台裝置的瀏覽器。
// 題目格式：「? 題目 => 正解 || 錯1 || 錯2 || 錯3」；沒有錯誤選項的題目照舊「看答案」。
const Quiz = (() => {
  const KEY = 'study-wrong';
  let wrong = {}, site = '', button;
  try { wrong = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(wrong)); } catch {} };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const shuffle = list => { for (let i = list.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
  const mine = () => Object.entries(wrong).filter(([id]) => id.startsWith(site));

  const style = el('style');
  style.textContent = '.choice{display:block;width:100%;text-align:left;margin-top:6px;padding:9px 10px;border:1px solid #cfded9;border-radius:8px;background:#fff;color:inherit;font:inherit;cursor:pointer}'
    + '.choice:disabled{cursor:default;color:#333}.choice.ok{background:#dcf3e3;border-color:#2e8b57;font-weight:700}.choice.no{background:#fde4e4;border-color:#c0392b}'
    + '.score{margin-top:10px;font-weight:700}.tool{margin-top:10px;padding:8px 14px;border:0;border-radius:8px;background:#146c5a;color:#fff;font:inherit;cursor:pointer}'
    + '.from{color:#667;font-size:.85em}';
  document.head.append(style);

  function item(d, answered){
    const q = el('div', 'q');
    if (d.from) q.append(el('div', 'from', d.from));
    q.append(el('div', '', (/^第 \d+ 題/.test(d.q) ? d.q : '練習：' + d.q)));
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
        if (ok) delete wrong[d.id];
        else wrong[d.id] = {q: d.q, a: d.a, others: d.others, why: d.why};
        save(); refresh();
        result.textContent = ok ? '✅ 答對了' : '❌ 答錯了，已收進錯題本';
        if (why) result.append(why);
        answered?.(ok);
      };
      return b;
    });
    q.append(...buttons, result);
    return q;
  }

  // 一個單元的題目＋得分＋重做
  function unit(box, key, questions, reasons){
    const wrap = el('div');
    const draw = () => {
      wrap.textContent = '';
      let done = 0, right = 0;
      const total = questions.filter(([, a]) => a.includes(' || ')).length;
      const score = el('div', 'score');
      const paint = () => score.textContent = `得分：答對 ${right}／已答 ${done}（共 ${total} 題選擇題）`;
      questions.forEach(([q, answer], i) => {
        const [a, ...others] = answer.split(' || ');
        wrap.append(item({id: `${key}|${q}`, q, a, others, why: reasons?.[i]}, ok => { done++; right += ok; paint(); }));
      });
      if (!total) return;
      const again = el('button', 'tool', '重做本單元'); again.type = 'button'; again.onclick = draw;
      paint(); wrap.append(score, again);
    };
    draw(); box.append(wrap);
  }

  function refresh(){ if (button) button.textContent = `📕 錯題本（${mine().length} 題）`; }

  function open(){
    document.getElementById('list').hidden = true;
    document.getElementById('detail').hidden = false;
    document.getElementById('name').textContent = '錯題本';
    const box = document.getElementById('units'); box.textContent = '';
    const list = mine();
    box.append(el('p', '', list.length ? '答對的題目下次打開就會移出。紀錄只存在這台裝置。' : '目前沒有錯題。'));
    for (const [id, d] of list) box.append(item({...d, id, from: id.split('|')[0].split('/').join('｜')}));
    scrollTo(0, 0);
  }

  // prefix：國中、國小、高中。三站同一個網域，靠開頭分開
  function mount(prefix){
    site = prefix;
    button = el('button', 'tool'); button.type = 'button'; button.onclick = open;
    document.getElementById('subjects').after(button);
    refresh();
  }
  return {unit, mount, refresh};
})();
