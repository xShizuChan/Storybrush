// The F7 menu. Each mod adds a tab: tab(name, () => [elements]). They're shown in a few groups, with a search box over all of them.
(() => {
  const tabs = [];
  const GROUPS = { '🧭 Help': ['Guide', 'Today'], '🎨 Look': ['Looks', 'Art', 'Sprites', 'Map', 'First person'], '🖼 Pictures': ['Pictures', 'Album', 'Folders'], '👥 People': ['People', 'Party', 'Monsters'], '⚔ Adventure': ['Fights', 'Class', 'Trade'], '🧰 Tools': ['Helpers', 'Saves', 'World', 'Tools'], '⚙ Setup': ['Setup'] };
  const groupOf = name => Object.keys(GROUPS).find(g => GROUPS[g].includes(name)) ?? '🧰 Tools';
  let panel = null, current = null, wanted = '';
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };

  // One settings object for all mods, saved as it changes.
  const saved = JSON.parse(localStorage.getItem('forge-mods') || '{}');
  const options = defaults => new Proxy(defaults, {
    get: (d, k) => saved[k] ?? d[k],
    set: (d, k, v) => { saved[k] = v; window.__sceneImages.put('forge-mods', JSON.stringify(saved)); return true; },
  });
  const check = (opt, key, label, changed) => el('label', { className: 'mm-check' },
    el('input', { type: 'checkbox', checked: opt[key], onchange: e => { opt[key] = e.target.checked; changed?.(); } }), label);
  const pick = (opt, key, label, choices, changed) => {
    const s = el('select', { onchange: e => { opt[key] = e.target.value; changed?.(); } }, ...choices.map(c => el('option', { textContent: c, value: c })));
    s.value = opt[key];
    return el('label', { className: 'mm-pick' }, label, s);
  };

  let pause;
  const last = {}; // the tab you had open in each group
  /** Everything in the menu with these words in it, from all tabs. */
  function find(words) {
    const all = words.toLowerCase().split(/\s+/), out = [];
    for (const t of tabs) {
      let head = '', said = null, count = 0, kids = [];
      try { kids = t.make(); } catch { }
      for (const k of kids) {
        if (!k) continue;
        if (k.tagName === 'H3') { head = k.textContent; continue; }
        const own = (k.textContent ?? '').toLowerCase(), text = `${t.name} ${head} ${own} ${k.title ?? ''}`.toLowerCase();
        if (!all.every(a => text.includes(a)) || !all.some(a => own.includes(a) || head.toLowerCase().includes(a))) continue;
        if (++count > 12) break;
        if (said !== head) out.push(el('h3', { className: 'mm-found', textContent: `${t.name} › ${said = head}`, title: 'Open this page', onclick: () => { wanted = ''; current = t.name; refresh(true); } }));
        out.push(k);
      }
    }
    return out.length ? out : [el('p', { className: 'mm-dim', textContent: 'Nothing here with that word. Try "color", "map" or "pictures".' })];
  }

  function refresh(force) {
    if (!panel) return;
    const on = document.activeElement;
    if (!force && panel.contains(on) && on.matches('textarea,select,input:not([type=checkbox])')) return; // keep what's being typed
    rebinding = null;
    const old = panel.querySelector('.mm-body'), top = old?.dataset.tab === current ? old.scrollTop : 0;
    const body = el('div', { className: 'mm-body' }, ...wanted ? find(wanted) : tabs.find(t => t.name === current).make()), group = groupOf(current), go = name => { wanted = ''; current = name; refresh(true); };
    body.dataset.tab = wanted ? '' : current;
    const button = (name, on, onclick) => el('button', { className: `small${on ? ' mm-on' : ''}`, textContent: name, onclick }), inGroup = tabs.filter(t => groupOf(t.name) === group);
    const search = panel.querySelector('.mm-find') ?? el('input', { className: 'mm-find', type: 'search', placeholder: 'Find a setting…', ariaLabel: 'Find a setting', oninput: e => { wanted = e.target.value.trim(); clearTimeout(pause); pause = setTimeout(() => { panel?.classList.toggle('mm-searching', !!wanted); panel?.querySelector('.mm-body').replaceChildren(...wanted ? find(wanted) : tabs.find(t => t.name === current).make()); }, 200); } });
    search.value = wanted;
    const typing = document.activeElement === search;
    panel.replaceChildren(
      el('header', {}, el('b', { textContent: 'Storybrush' }), search, el('button', { className: 'small', textContent: '✕', ariaLabel: 'Close', onclick: toggle })),
      el('nav', { className: 'mm-groups' }, ...Object.keys(GROUPS).map(g => button(g, g === group && !wanted, () => go(tabs.find(t => groupOf(t.name) === g && t.name === last[g])?.name ?? GROUPS[g][0])))),
      inGroup.length > 1 ? el('nav', { className: 'mm-tabs' }, ...GROUPS[group].map(n => inGroup.find(t => t.name === n)).filter(Boolean).map(t => button(t.name, t.name === current, () => go(t.name)))) : '',
      body);
    panel.classList.toggle('mm-searching', !!wanted);
    if (typing) search.focus();
    last[group] = current;
    body.scrollTop = top;
  }
  function toggle() {
    rebinding = null; // closed while it waited for a key
    if (panel) { panel.remove(); panel = null; wanted = ''; return; }
    current ??= tabs[0].name;
    panel = el('aside', { id: 'mod-menu' });
    for (const t of ['keydown', 'keyup', 'keypress', 'pointerdown', 'mousedown', 'wheel']) panel.addEventListener(t, e => { if (!/^F\d+$/.test(e.key ?? '')) e.stopPropagation(); }); // typing here must not move the player
    document.body.append(panel);
    refresh(true);
  }
  // ---- Your own keys for the mod: the key you chose is handed on as the usual one, so nothing else has to know ----
  const MODKEYS = { F7: 'The mod menu', F8: 'Draw this scene', F6: 'Move or hide panels', F2: 'Take a photo', F10: 'Hide everything', r: 'What can I do here?', v: 'First person', x: 'Attack, or stop attacking', z: 'Heal with something from your bag' };
  const bound = options({ keys: {} }), same = (a, b) => a.toLowerCase() === b.toLowerCase(), handed = new WeakSet();
  let rebinding = null;
  const keyOf = k => bound.keys[k] ?? k, show = k => k.length === 1 ? k.toUpperCase() : k;
  for (const type of ['keydown', 'keyup']) window.addEventListener(type, e => {
    if (rebinding) { e.stopImmediatePropagation(); e.preventDefault(); if (type === 'keydown') { const set = rebinding; rebinding = null; set(e); } return; } // first in line, so the key you press does nothing else
    if (handed.has(e) || !e.key || e.target.matches?.('input,textarea,select,[contenteditable]')) return;
    const to = Object.keys(bound.keys).find(k => same(bound.keys[k], e.key)), old = Object.keys(bound.keys).some(k => same(k, e.key));
    if (!to && !old) return;
    e.stopImmediatePropagation(); e.preventDefault(); // the key you moved away from no longer does it
    if (!to) return;
    const copy = new KeyboardEvent(type, { key: to, code: to.length === 1 ? `Key${to.toUpperCase()}` : to, repeat: e.repeat, bubbles: true, cancelable: true });
    handed.add(copy); e.target.dispatchEvent(copy);
  }, true);
  const keysUI = () => [el('div', { className: 'fc-keys' }, ...Object.entries(MODKEYS).flatMap(([k, name]) => [
    el('button', { className: 'small', textContent: show(keyOf(k)), title: 'Click, then press the key you want. Esc keeps it.', onclick: e => {
      e.target.textContent = 'Press a key…';
      rebinding = p => {
        const taken = Object.keys(MODKEYS).find(o => o !== k && same(keyOf(o), p.key));
        if (p.key !== 'Escape' && !taken && !['Shift', 'Control', 'Alt', 'Meta', 'Enter', ' '].includes(p.key)) { const keys = { ...bound.keys }; if (same(p.key, k)) delete keys[k]; else keys[k] = p.key; bound.keys = keys; }
        refresh(true);
      };
    } }), el('span', { textContent: name })])),
    el('p', { className: 'mm-dim', textContent: "Pick keys the game doesn't use. The game's own keys are changed in its Options > Controls." })];
  /** A big window over the game, which stands still while it's open. Esc or a click beside it closes it. */
  let sheets = 0;
  /** Keeps the world still while one of our windows is open, whatever the game's own windows do meanwhile. */
  function hold() {
    const c = window.__play, P = c && Object.getPrototypeOf(c);
    if (!P?.setUiHold) return;
    if (!P.__sheets) { const set = P.setUiHold; P.__sheets = true; P.setUiHold = function (on) { this.__own = on; set.call(this, on || sheets > 0); }; }
    c.setUiHold(c.__own ?? !!c.uiHold);
  }
  function sheet(title, className, ...kids) {
    hold(); sheets++; hold();
    let open = true;
    const free = () => { if (open) { open = false; sheets--; hold(); } }, shut = () => { free(); box.close(); };
    const body = el('div', { className: 'mm-sheet-body' }, ...kids), head = el('header', {}, el('h2', { textContent: title }), el('button', { className: 'small', textContent: '✕', ariaLabel: 'Close', onclick: shut }));
    const box = el('dialog', { className: `mm-sheet ${className}`, onclose: () => { free(); box.remove(); }, onpointerdown: e => { if (e.target === box) shut(); } }, el('div', { className: 'mm-sheet-in' }, head, body));
    for (const t of ['keydown', 'keyup', 'keypress', 'pointerdown', 'mousedown', 'wheel']) box.addEventListener(t, e => { if (!/^F\d+$/.test(e.key ?? '')) e.stopPropagation(); });
    document.body.append(box);
    box.showModal();
    return { box, head, body, close: shut };
  }
  window.addEventListener('keydown', e => { if (e.key === 'F7' && !e.repeat) { e.preventDefault(); toggle(); } }, true);

  document.head.append(el('style', { textContent: `
#mod-menu{position:fixed;right:16px;top:16px;bottom:16px;width:380px;z-index:99998;display:flex;flex-direction:column;gap:10px;background:color-mix(in srgb,var(--panel) 96%,transparent);color:var(--text);border:1px solid var(--accent);border-radius:8px;padding:14px;box-sizing:border-box;font-family:var(--ui-font);font-size:16px}
#mod-menu header{display:flex;justify-content:space-between;align-items:center}
#mod-menu header b{font-size:18px;color:var(--accent)}
#mod-menu nav{display:flex;flex-wrap:wrap;gap:4px}
#mod-menu .mm-groups{display:grid;grid-template-columns:repeat(3,1fr)}
#mod-menu .mm-groups button{padding-block:7px}
#mod-menu .mm-tabs{border-top:1px solid var(--border);padding-top:8px}
#mod-menu .mm-tabs button{border-color:transparent;background:none}
#mod-menu .mm-tabs .mm-on{background:color-mix(in srgb,var(--accent) 22%,transparent);color:var(--accent)}
#mod-menu header input.mm-find{flex:1;width:auto;margin:0 10px;min-width:0}
#mod-menu.mm-searching nav{display:none}
#mod-menu .mm-found{cursor:pointer}
#mod-menu .mm-on{background:var(--accent);color:var(--bg)}
#mod-menu .mm-body{zoom:var(--mm-zoom,1);overflow-y:auto;min-height:0;flex:1;overflow-wrap:anywhere}
#mod-menu section{padding:10px 0;border-top:1px solid var(--border)}
#mod-menu h3{margin:16px 0 6px;font-size:16px;color:var(--accent)}
#mod-menu p{margin:6px 0}
#mod-menu :is(textarea,select,input:not([type=checkbox],[type=range])){width:100%;box-sizing:border-box;margin:3px 0;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:4px;padding:6px;font:inherit;font-size:14px;resize:vertical}
#mod-menu input[type=color]{height:34px;padding:3px;cursor:pointer}
#mod-menu .mm-check{display:flex;gap:8px;align-items:center;margin:6px 0}
#mod-menu .mm-pick{display:grid;grid-template-columns:100px 1fr;align-items:center;margin:8px 0}
#mod-menu .mm-row{display:flex;gap:8px;margin-top:6px;flex-wrap:wrap}
#mod-menu .mm-dim{color:var(--text-dim);font-size:13px}
.mm-sheet{padding:0;border:0;background:none;width:min(980px,94vw);max-width:none;height:min(820px,90vh);max-height:none;color:var(--text);font-family:var(--ui-font);font-size:15px}
.mm-sheet::backdrop{background:#000a;backdrop-filter:blur(3px)}
.mm-sheet-in{box-sizing:border-box;width:100%;height:100%;display:flex;flex-direction:column;background:var(--panel);border:1px solid var(--accent);border-radius:14px;box-shadow:0 24px 90px #000c;overflow:hidden}
.mm-sheet header{display:flex;gap:12px;align-items:center;padding:14px 18px;border-bottom:1px solid var(--border)}
.mm-sheet header h2{margin:0;font-size:21px;color:var(--accent)}.mm-sheet header>button:last-child{margin-left:auto}
.mm-sheet-body{flex:1;min-height:0;overflow-y:auto;padding:14px 18px}
.mm-sheet :is(input[type=search],input[type=text],select){background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:6px;padding:6px 10px;font:inherit}
.mm-sheet :is(.mm-pick,.mm-check){display:flex;gap:10px;align-items:center;margin:8px 0}.mm-sheet .mm-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}.mm-sheet .mm-dim{opacity:.7;font-size:14px}
.mm-sheet.small-sheet{width:min(560px,94vw);height:max-content;max-height:90vh}
#mod-menu .mm-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#mod-menu .mm-grid button{padding:0 0 4px;border:1px solid var(--border);background:var(--bg);color:inherit;font:inherit;font-size:13px;cursor:pointer;overflow:hidden}
#mod-menu .mm-grid img{width:100%;aspect-ratio:3/2;object-fit:cover;display:block}` }));

  window.__modMenu = { el, check, pick, options, refresh, toggle, keysUI, keyOf: k => show(keyOf(k)), show: name => { current = name; wanted = ''; if (panel) refresh(true); else toggle(); },
    sheet, tab: (name, make, first) => tabs[first ? 'unshift' : 'push']({ name, make }) }; // first: in front of the other tabs
})();
