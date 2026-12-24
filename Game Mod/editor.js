// Fix your world while you play: the texts the AI reads about it (F7 > World), and tools for the game's Schedule window.
(() => {
  const S = window.__sceneImages, { el, refresh, tab, toggle } = window.__modMenu;

  // ---- Every text about the world ----
  const KINDS = { narrativeRules: 'Rule', notes: 'Note', threads: 'Story thread', quests: 'Quest', calendar: 'Calendar', regions: 'Place', unbounded: '', entities: '', npcTemplates: '', objectTemplates: '', itemTemplates: '' }; // what's said in front of the name
  const TEXT = /^(description|summary|text|premise|stakes|successOutcome|failureOutcome|missedConsequence|memory|mindset)$/, PEOPLE = /^(npcs?|npcTemplates?|populations?|members|residents)$/; // also people the game has only planned so far: no type, no voice yet
  /** The texts with that word in them: [{ what, o, k, locked }], where o[k] is the text. Texts about children and teenagers are locked. */
  function find(w, word) {
    const want = word.toLowerCase(), seen = new Set(), out = [];
    const walk = (o, kind, what, locked, person) => {
      if (!o || typeof o !== 'object' || ArrayBuffer.isView(o) || seen.has(o)) return;
      seen.add(o);
      if (o.name || o.title) what = [kind, o.name || o.title].filter(Boolean).join(': ');
      const list = person && !o.name && !o.description;
      if (!list && (person || o.type === 'npc' || o.type === 'player' || o.voiceProfile)) locked ||= S.isYoung(o);
      for (const [k, v] of Object.entries(o)) if (typeof v !== 'string') walk(v, kind, what, locked, list || PEOPLE.test(k)); else if (TEXT.test(k) && v.toLowerCase().includes(want)) out.push({ what, o, k, locked });
    };
    for (const k in KINDS) walk(w[k], KINDS[k], KINDS[k], false, PEOPLE.test(k));
    return out;
  }
  const was = new WeakMap(); // object → { key: { old, now } }: the text before you changed it, and yours
  let word = '';
  function text(o, k, rows, locked) {
    let shown = o[k] ?? '';
    const box = el('textarea', { className: 'fe-text', rows, value: shown, readOnly: !!locked, title: locked ? "Texts about children and teenagers can't be changed here" : '' });
    const yours = () => { const x = was.get(o)?.[k]; return x && x.now === o[k] ? x : null; }; // no longer once the game has written a newer one
    const back = el('button', { className: 'small', textContent: 'Put the old text back', onclick: () => { const x = yours(); if (x) o[k] = x.old; box.sync(); } });
    box.sync = () => { const now = o[k] ?? ''; if (now !== shown) box.value = shown = now; back.hidden = !yours(); };
    box.sync();
    box.oninput = () => { // counts at once, so closing the menu loses nothing
      if ((o[k] ?? '') !== shown) return box.sync(); // the game wrote a newer text a moment ago
      const old = yours()?.old ?? shown;
      o[k] = shown = box.value; was.set(o, { ...was.get(o), [k]: { old, now: shown } }); back.hidden = false;
    };
    return el('div', {}, box, back);
  }
  const playing = () => S.world?.player && document.querySelector('.game-root') ? S.world : null;
  let page; // the world this page was made for
  setInterval(() => {
    if (page === undefined) return;
    if (page !== playing()) { page = playing(); refresh(true); }
    for (const box of document.querySelectorAll('.fe-text')) box.sync();
  }, 400);
  tab('World', () => {
    const w = page = playing();
    if (!w) return [el('p', { className: 'mm-dim', textContent: 'Load or start a game first.' })];
    const list = el('div'), show = () => {
      const hits = word.length > 2 ? find(w, word) : [];
      list.replaceChildren(...hits.slice(0, 30).flatMap(h => [el('p', { className: 'mm-dim', textContent: h.what }), text(h.o, h.k, 3, h.locked)]),
        el('p', { className: 'mm-dim', textContent: word.length < 3 ? 'Type at least 3 letters.' : hits.length > 30 ? `30 of ${hits.length} are shown. A longer word finds fewer.` : hits.length ? '' : 'Nothing else has that word in it.' }));
    };
    show();
    return [
      el('h3', { textContent: 'The story behind your world' }),
      el('p', { textContent: 'The AI reads this before everything it writes. If something in it doesn\'t fit your story, change it here. It counts right away, and your next save keeps it.' }),
      text(w, 'worldBackground', 12),
      ...(w.memorySummary ? [el('h3', { textContent: 'What the AI remembers' }), el('p', { textContent: 'Older events, summed up by the AI. The last few turns are remembered separately, so an old idea can come up once or twice more.' }), text(w, 'memorySummary', 8)] : []),
      el('h3', { textContent: 'Find a word everywhere' }),
      el('p', { textContent: 'An idea that slipped in is often in places, people and quests too. Search for a word, like "dragon", and correct it where it stands.' }),
      el('input', { type: 'search', value: word, placeholder: 'A word', ariaLabel: 'A word to find in your world', oninput: e => { word = e.target.value.trim(); show(); } }),
      list,
    ];
  });

  // ---- A day plan. rows: [{ start: '08:00', end: '13:00', location, role }] ----
  const mins = t => { const [h, m] = t.split(':').map(Number); return (h * 60 + (m || 0)) % 1440; }, clock = m => [Math.floor(m / 60) % 24, m % 60].map(n => String(n).padStart(2, '0')).join(':');
  /** The hours with nothing planned, as [start, end]. */
  function gaps(rows) {
    const busy = Array(1440).fill(false), out = [];
    for (const r of rows) for (let a = mins(r.start), n = (mins(r.end) - a + 1440) % 1440 || 1440, i = 0; i < n; i++) busy[(a + i) % 1440] = true;
    if (!busy.includes(true)) return [['00:00', '24:00']];
    for (let i = 0; i < 1440; i++) if (!busy[i] && busy[(i + 1439) % 1440]) { let n = 1; while (!busy[(i + n) % 1440]) n++; out.push([clock(i), clock(i + n)]); }
    return out;
  }
  const DAYS = {
    'Day shift': [['22:00', '06:00', 'sleep'], ['06:00', '08:00', 'leisure'], ['08:00', '12:00', 'work'], ['12:00', '13:00', 'leisure'], ['13:00', '17:00', 'work'], ['17:00', '22:00', 'leisure']],
    'Night shift': [['08:00', '16:00', 'sleep'], ['16:00', '20:00', 'leisure'], ['20:00', '00:00', 'work'], ['00:00', '01:00', 'leisure'], ['01:00', '06:00', 'work'], ['06:00', '08:00', 'leisure']],
    'Day off': [['23:00', '08:00', 'sleep'], ['08:00', '14:00', 'leisure'], ['14:00', '23:00', 'leisure']],
  };
  /** A new plan for someone: one of DAYS, or 'Fill the gaps'. Places come from their own plan, or else from where most people go for that. */
  function fill(w, e, kind) {
    const rows = structuredClone(e.schedule ?? []), turn = {};
    const spot = role => {
      const own = [...new Set((e.schedule ?? []).filter(r => r.role === role).map(r => r.location))];
      if (own.length) return own[(turn[role] = (turn[role] ?? -1) + 1) % own.length];
      const count = {};
      for (const p of w.entities ?? []) for (const r of p.schedule ?? []) if (r.role === role) count[r.location] = (count[r.location] ?? 0) + 1;
      return Object.keys(count).sort((a, b) => count[b] - count[a])[0] ?? w.regions[0]?.name ?? '';
    };
    if (DAYS[kind]) return DAYS[kind].map(([start, end, role]) => ({ start, end, location: spot(role), role }));
    for (const [start, end] of gaps(rows)) { const i = rows.findIndex(r => mins(r.end) === mins(start)); rows.splice(i < 0 ? rows.length : i + 1, 0, { start, end, location: spot('leisure'), role: 'leisure' }); }
    return rows;
  }
  /** What's done there moves up or down; the times stay, so the day keeps its shape. */
  function shift(rows, i, by) {
    const out = structuredClone(rows), a = out[i], b = out[i + by];
    if (b) [a.location, a.role, b.location, b.role] = [b.location, b.role, a.location, a.role];
    return out;
  }

  // ---- Click a place on the map ----
  function pickPlace(w, title, done) {
    const s = window.__vivScene, cam = s.cameras.main, canvas = s.game.canvas, from = [s.followEnabled, cam.scrollX, cam.scrollY, s.zoomTarget], zoom = cam.zoom, PX = 32;
    s.zoomAnchor = null; // or the game zooms around where your mouse wheel was last
    const rooms = [...w.regions].sort((a, b) => window.__rooms.area(a) - window.__rooms.area(b)), has = (r, [x, y]) => x >= r.position[0] && y >= r.position[1] && x < r.position[0] + r.size[0] && y < r.position[1] + r.size[1];
    const frame = el('div', { id: 'fe-frame' }, el('b')), size = () => canvas.getBoundingClientRect();
    let here = [], up = 0, last = null, drag = null, moved = 0, loop;
    const look = e => { const r = size(), p = cam.getWorldPoint((e.clientX - r.x) * cam.width / r.width, (e.clientY - r.y) * cam.height / r.height), at = [p.x / PX, w.gridSize[1] - p.y / PX], now = rooms.filter(r => has(r, at)); if (now[0] !== here[0]) up = 0; here = now; };
    const draw = () => {
      loop = requestAnimationFrame(draw);
      if (last && !drag) look(last);
      const r = here[up], c = size(), k = c.width / cam.width * cam.zoom, v = cam.worldView;
      frame.hidden = !r;
      if (!r) return;
      frame.firstChild.textContent = r.name;
      Object.assign(frame.style, { left: `${c.x + (r.position[0] * PX - v.x) * k}px`, top: `${c.y + ((w.gridSize[1] - r.position[1] - r.size[1]) * PX - v.y) * k}px`, width: `${r.size[0] * PX * k}px`, height: `${r.size[1] * PX * k}px` });
    };
    const end = name => {
      cancelAnimationFrame(loop); layer.remove(); document.body.classList.remove('fe-picking'); canvas.classList.remove('fe-map'); window.removeEventListener('keydown', esc, true);
      cam.setZoom(zoom);
      [s.followEnabled, cam.scrollX, cam.scrollY, s.zoomTarget] = from;
      done(name);
    };
    const esc = e => { e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); end(null); } };
    const layer = el('div', { id: 'fe-pick',
      onpointerdown: e => { if (e.button) return; layer.setPointerCapture(e.pointerId); drag = [e.clientX, e.clientY]; moved = 0; },
      onpointermove: e => {
        last = e;
        if (!drag) return look(e);
        const [dx, dy] = [e.clientX - drag[0], e.clientY - drag[1]], k = size().width / cam.width * cam.zoom;
        moved += Math.abs(dx) + Math.abs(dy); drag = [e.clientX, e.clientY];
        if (moved > 6) { s.followEnabled = false; cam.scrollX -= dx / k; cam.scrollY -= dy / k; }
      },
      onpointerup: e => { if (!drag) return; drag = null; look(e); if (moved <= 6 && here[up]) end(here[up].name); },
      oncontextmenu: e => { e.preventDefault(); if (here.length) up = (up + 1) % here.length; },
      onwheel: e => { s.zoomTarget = Math.max(.35, Math.min(3, (s.zoomTarget ?? cam.zoom) * (e.deltaY < 0 ? 1.2 : 1 / 1.2))); },
    }, frame, el('div', { className: 'fe-bar' }, el('b', { textContent: title }), el('span', { textContent: 'Drag to look around, scroll to zoom, right-click for the bigger place around it.' }), el('button', { textContent: 'Cancel', onpointerdown: e => e.stopPropagation(), onpointerup: e => e.stopPropagation(), onclick: () => end(null) })));
    canvas.classList.add('fe-map'); document.body.classList.add('fe-picking'); document.body.append(layer);
    window.addEventListener('keydown', esc, true);
    draw();
  }

  // ---- The tools in the Schedule window ----
  let copied = null; // { name, rows }
  const pasts = new WeakMap(); // person → { rows, text, past }: how the day was, while its window is open
  const propsOf = n => { const p = n[Object.keys(n).find(k => k.startsWith('__reactFiber$'))]?.return?.memoizedProps; return p?.entity && p.world?.regions && p.changed ? p : null; }; // what the game gave this window: who, which world, and "it changed"
  /** Every change is a step to undo, also yours in the game's own fields and the AI's, which can still come seconds later. */
  function track({ entity: e, changed }) {
    const text = JSON.stringify(e.schedule ?? []), h = pasts.get(e);
    if (!h) pasts.set(e, { rows: e.schedule, text, past: [] });
    else { if (h.text !== text) h.past.push(h.text); h.text = text; if (h.rows !== e.schedule) { h.rows = e.schedule; changed(); } } // a new plan: the window still shows the old one
    return pasts.get(e);
  }
  function put(p, rows, undo) {
    const { entity: e, changed } = p, h = track(p);
    e.schedule = h.rows = h.mine = rows;
    if (undo) h.text = JSON.stringify(rows); else track(p);
    if (e.walk?.owner === 'ambient') e.walk = undefined; // as the game does it after an edit: they follow the new plan now
    if (e.activity?.asleep) e.activity = null;
    e.repathAfter = undefined;
    changed();
    setTimeout(tools, 60);
  }
  async function askAI(p, wish, b) {
    const before = p.entity.schedule;
    b.disabled = true; b.textContent = '✨ Writing…';
    try { await window.__routine(p.world, p.entity, { change: wish || undefined }); } catch (e) { console.warn('[editor]', e); }
    b.disabled = false; b.textContent = '✨ Let the AI plan it';
    if (p.entity.schedule === before) return S.toast(wish ? 'The AI left the day as it is' : "The AI didn't answer with a plan. Try again in a moment");
    if (p.entity.schedule === pasts.get(p.entity)?.mine) return S.toast("You changed the day in the meantime, so the AI's plan isn't used");
    put(p, p.entity.schedule);
  }
  function bar(root) {
    const p = () => propsOf(root), wish = el('input', { placeholder: 'What should change? (optional)', ariaLabel: 'What the AI should change' });
    const paste = el('button', { className: 'small', onclick: () => put(p(), structuredClone(copied.rows)) }), back = el('button', { className: 'small', textContent: '↶ Undo', onclick: () => { const { past } = track(p()); if (past.length) put(p(), JSON.parse(past.pop()), true); } }), free = el('p', { className: 'muted' });
    const days = el('select', { ariaLabel: 'Fill the day', onchange: () => { put(p(), fill(p().world, p().entity, days.value)); days.value = ''; } }, el('option', { value: '', textContent: 'Fill the day…' }), ...['Fill the gaps', ...Object.keys(DAYS)].map(k => el('option', { value: k, textContent: k })));
    const ai = el('button', { className: 'small', textContent: '✨ Let the AI plan it', onclick: () => askAI(p(), wish.value.trim(), ai) });
    const live = window.__routine && p().world === S.world && p().entity.type === 'npc';
    pasts.delete(p().entity); // a window just opened: what happened since the last time isn't yours to undo
    const node = el('div', { className: 'fe-tools' }, el('div', {}, el('button', { className: 'small', textContent: 'Copy', title: 'Copy this day, for someone else', onclick: () => { const { entity: e } = p(); copied = { name: e.name, rows: structuredClone(e.schedule ?? []) }; tools(); } }), paste, days, back), live ? el('div', {}, wish, ai) : null, free);
    wish.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') ai.click(); });
    node.update = () => {
      if (!p()) return;
      const { past } = track(p()), none = gaps(p().entity.schedule ?? []);
      paste.hidden = !copied; paste.textContent = copied ? `Paste ${copied.name}'s day` : '';
      back.hidden = !past.length;
      const t = none.length ? `Nothing planned: ${none.map(g => g.join('–')).join(', ')}` : '';
      if (free.textContent !== t) free.textContent = t;
    };
    return node;
  }
  function rowTools(root, row) {
    const at = () => [...root.children].indexOf(row), p = () => propsOf(root), move = by => put(p(), shift(p().entity.schedule, at(), by));
    row.addEventListener('keydown', e => { // ↑ and ↓ in a time; the game takes it over when you leave the field
      const by = { ArrowUp: 15, ArrowDown: -15 }[e.key];
      if (!by || e.target.tagName !== 'INPUT') return;
      e.preventDefault();
      e.target.value = clock((mins(e.target.value) + by * (e.shiftKey ? 4 : 1) + 1440) % 1440);
    });
    for (const i of row.querySelectorAll('input')) i.title = '↑ and ↓ change it by 15 minutes, with Shift by an hour';
    const b = (textContent, title, onclick) => el('button', { className: 'small', textContent, title, ariaLabel: title, onclick });
    return el('span', { className: 'fe-row' }, p().world === S.world && window.__vivScene ? b('📍', 'Click the place on the map', () => {
      const e = p().entity, r = e.schedule[at()];
      pickPlace(p().world, `Where is ${e.name} from ${r.start} to ${r.end}?`, name => {
        const i = e.schedule.indexOf(r), rows = structuredClone(e.schedule);
        if (!name) return;
        if (i < 0) return S.toast('The day has changed in the meantime. Pick the place again');
        rows[i].location = name; put(p(), rows);
      });
    }) : null, b('▲', 'Do this earlier: swaps with the one above, the times stay', () => move(-1)), b('▼', 'Do this later: swaps with the one below, the times stay', () => move(1)));
  }
  function tools() {
    for (const root of document.querySelectorAll(':is(.modal-body,td)>div:has(>button.small:last-child)')) {
      if (!propsOf(root)) continue;
      if (!root.previousElementSibling?.classList.contains('fe-tools')) root.before(bar(root));
      root.previousElementSibling.update();
      for (const row of root.children) if (row.tagName === 'DIV' && !row.querySelector('.fe-row')) row.append(rowTools(root, row));
    }
  }
  setInterval(tools, 400);

  window.__editor = { find, gaps, fill, shift, pickPlace };
  document.head.append(el('style', { textContent: `
.fe-tools{display:grid;gap:6px;margin-bottom:10px}.fe-tools>div{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.fe-tools input{flex:1;min-width:180px}.fe-tools p{margin:0;font-size:.9em}.fe-tools p:empty,.fe-tools [hidden]{display:none}
.fe-tools+div select:first-of-type{min-width:150px}.fe-row{display:flex;gap:3px}.fe-row button{padding-inline:6px}
.modal-body:has(>.fe-tools){min-width:min(640px,86vw)}
body.fe-picking>:not(#fe-pick){visibility:hidden}body.fe-picking #root *{visibility:hidden}body.fe-picking #root canvas.fe-map{visibility:visible}
#fe-pick{position:fixed;inset:0;z-index:99999;cursor:crosshair;touch-action:none;user-select:none;font-family:var(--ui-font)}
#fe-frame{position:absolute;box-sizing:border-box;border:3px solid var(--accent);border-radius:6px;background:color-mix(in srgb,var(--accent) 18%,transparent);pointer-events:none}
#fe-frame b{position:absolute;left:50%;top:50%;translate:-50% -50%;padding:4px 10px;border-radius:8px;background:var(--panel);color:var(--text);white-space:nowrap}
.fe-bar{position:absolute;left:50%;top:18px;translate:-50% 0;display:flex;flex-wrap:wrap;justify-content:center;gap:6px 14px;align-items:center;max-width:92vw;box-sizing:border-box;padding:10px 16px;border:1px solid var(--accent);border-radius:12px;background:var(--panel);color:var(--text);cursor:default}` }));
})();
