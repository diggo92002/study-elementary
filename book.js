// 書頁模式：把一科的單元變成一頁一頁的書。翻頁、目錄、書籤、字級；只存在這台裝置
// 一頁的編號是「單元 key#頁名」，之後增加單元，書籤也不會跑掉
const Book = (() => {
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem('study-book-' + k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem('study-book-' + k, JSON.stringify(v)); } catch {} };
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const btn = (text, label, fn) => { const b = make('button', '', text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); b.onclick = fn; return b; };
  const SIZES = [['小', 16], ['中', 19], ['大', 23], ['特大', 28]];
  let marks = load('marks', []), size = load('size', 1), last = load('last', {});
  let root, body, toc, pageNo, star, prev, next, pages = [], now = 0, bookId = '', opener;

  const style = make('style');
  style.textContent = `.book{position:fixed;inset:0;z-index:9;background:#e6ded0;display:flex;flex-direction:column;color:#2b2620}
.book[hidden],.book [hidden]{display:none!important}
.book nav{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:8px 12px;background:#146c55}
.book nav:first-child{padding-top:max(8px,env(safe-area-inset-top))}.book nav:last-child{padding-bottom:max(8px,env(safe-area-inset-bottom))}
.book nav button{min-width:44px;min-height:44px;padding:6px 12px;background:#fff;color:#146c55;font-weight:700}
.book nav button:disabled{opacity:.45;cursor:default}.book nav button[aria-pressed=true]{background:#ffd84d;color:#4a3500}
.book nav span{color:#fff;font-size:14px;text-align:center}
.sheet{flex:1;overflow:auto;width:calc(100% - 20px);max-width:680px;margin:10px auto;background:#fffdf7;border-radius:4px 14px 14px 4px;box-shadow:inset 12px 0 14px -12px #0004,0 2px 10px #0003;padding:20px 18px 32px 24px;overscroll-behavior:contain;overflow-wrap:anywhere}
.sheet h2{margin:0 0 2px;font-size:1.3em;line-height:1.35}.sheet h3{margin:14px 0 6px;color:#146c55;font-size:1.05em}
.sheet p,.sheet li{line-height:1.8}.sheet small,.sheet .words small,.sheet .words th{font-size:.8em}
.sheet ul,.sheet ol{padding-left:1.4em}.sheet ul{list-style:disc}.sheet li{display:list-item;background:none;border:0;padding:0;margin-top:6px}
.sheet .words{font-size:1em}.sheet .words td:first-child{font-size:1.6em}
.sheet.next{animation:pgn .22s ease-out}.sheet.prev{animation:pgp .22s ease-out}
@keyframes pgn{from{transform:translateX(40px);opacity:.3}}@keyframes pgp{from{transform:translateX(-40px);opacity:.3}}
@media (prefers-reduced-motion:reduce){.sheet.next,.sheet.prev{animation:none}}
.toc button{display:block;width:100%;text-align:left;margin-top:6px;background:#fff;color:#2b2620;border:1px solid #dccfb8}
.toc button[aria-current]{border:2px solid #146c55;font-weight:700}`;
  document.head.append(style);

  function build(){
    root = make('div', 'book'); root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', '書頁模式');
    const top = make('nav'), bottom = make('nav');
    star = btn('☆', '加入書籤', toggleMark);
    const letter = btn('字 ' + SIZES[size][0], '改變字的大小', () => { size = (size + 1) % SIZES.length; save('size', size); letter.textContent = '字 ' + SIZES[size][0]; font(); });
    top.append(btn('✕', '關閉書頁模式', close), btn('目錄', '', () => showToc(toc.hidden)), letter, star);
    prev = btn('◀ 上一頁', '', () => go(now - 1)); next = btn('下一頁 ▶', '', () => go(now + 1)); pageNo = make('span');
    bottom.append(prev, pageNo, next);
    body = make('div', 'sheet'); toc = make('div', 'sheet toc'); toc.hidden = true; body.tabIndex = -1;
    root.append(top, body, toc, bottom); document.body.append(root);
    document.addEventListener('keydown', e => {
      if (root.hidden) return;
      if (e.key === 'Escape') toc.hidden ? close() : showToc(false);
      else if (toc.hidden && e.key === 'ArrowRight') go(now + 1);
      else if (toc.hidden && e.key === 'ArrowLeft') go(now - 1);
      else if (e.key === 'Tab'){
        const f = [...root.querySelectorAll('button:not(:disabled),summary')].filter(x => x.offsetParent), a = f[0], z = f.at(-1);
        if (e.shiftKey && document.activeElement === a){ e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z){ e.preventDefault(); a.focus(); }
      }
    });
    let x = null, y;
    body.addEventListener('touchstart', e => { x = e.touches.length === 1 ? e.touches[0].clientX : null; y = e.touches[0].clientY; }, {passive: true});
    body.addEventListener('touchend', e => {
      if (x === null) return;
      const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y; x = null;
      if (Math.abs(dx) > 60 && Math.abs(dy) < Math.abs(dx) / 2) go(now + (dx < 0 ? 1 : -1));
    }, {passive: true});
    font();
  }
  const font = () => { for (const s of [body, toc]) s.style.fontSize = SIZES[size][1] + 'px'; };

  function go(i, quiet){
    if (i < 0 || i >= pages.length) return;
    const dir = i > now ? 'next' : 'prev'; now = i;
    const p = pages[i];
    p.node ||= p.make();   // 做過的頁留著，翻回來時作答和得分還在
    body.replaceChildren(p.node); body.scrollTop = 0;
    body.classList.remove('next', 'prev');
    if (!quiet){ void body.offsetWidth; body.classList.add(dir); }
    pageNo.textContent = `${i + 1}／${pages.length}`;
    prev.disabled = i === 0; next.disabled = i === pages.length - 1;
    last[bookId] = p.id; save('last', last); paintStar(); showToc(false);
  }
  const paintStar = () => { const on = marks.includes(pages[now].id); star.textContent = on ? '★' : '☆'; star.setAttribute('aria-pressed', on); star.setAttribute('aria-label', on ? '拿掉書籤' : '加入書籤'); };
  function toggleMark(){ const id = pages[now].id; marks = marks.includes(id) ? marks.filter(m => m !== id) : [...marks, id]; save('marks', marks); paintStar(); if (!toc.hidden) showToc(true); }

  function showToc(on){
    toc.hidden = !on; body.hidden = on;
    if (!on) return;
    toc.replaceChildren(make('h2', '', '目錄'));
    const mine = pages.map((p, i) => [p, i]).filter(([p]) => marks.includes(p.id));
    if (mine.length) toc.append(make('h3', '', '★ 書籤'), ...mine.map(([p, i]) => btn(`${p.unit}｜${p.part}`, '', () => go(i))));
    let term = '', here;
    pages.forEach((p, i) => {
      if (p.term !== term) toc.append(make('h3', '', term = p.term));
      if (!p.first) return;
      const b = btn(`${p.unit}（第 ${i + 1} 頁）`, '', () => go(i));
      if (p.key === pages[now].key){ b.setAttribute('aria-current', 'true'); here = b; }
      toc.append(b);
    });
    toc.scrollTop = 0; if (!mine.length) here?.scrollIntoView({block: 'center'});
  }

  // units：[{term, unit, ver, key, parts: [[頁名, 產生內容的函式]]}]
  function open(id, units){
    if (!root) build();
    bookId = id; opener = document.activeElement; pages = [];
    for (const u of units) u.parts.forEach(([part, fn], n) => pages.push({...u, part, first: !n, id: `${u.key}#${part}`, make: () => {
      const page = make('div'); page.append(make('h2', '', u.unit), make('small', '', [u.ver, part].filter(Boolean).join('｜')), fn()); return page;
    }}));
    if (!pages.length) return;
    root.hidden = false; document.body.style.overflow = 'hidden';
    now = 0; go(Math.max(0, pages.findIndex(p => p.id === last[id])), true); body.focus();
  }
  function close(){ root.hidden = true; document.body.style.overflow = ''; opener?.focus?.(); }
  return {open};
})();
