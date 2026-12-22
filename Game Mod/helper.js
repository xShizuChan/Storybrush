// Getting around: walking to your quest, a compass, a wheel of things to do and a tidier story log.
// The installer lets the game hand over its own "walk there" and "do this" (window.__game), so nothing here fakes clicks.
(() => {
  const { el, check, pick, options, refresh, tab } = window.__modMenu;
  const S = window.__sceneImages, { toast } = S, M = window.__map;
  const opt = options({ autoQuest: false, compass: true, wheel: true, logFaces: true, talkOnly: false, warn: true });
  const world = () => S.world?.player?.pos && document.querySelector('.game-root') ? S.world : null;
  const at = e => [e.pos[0] + e.size[0] / 2, e.pos[1] + e.size[1] / 2];
  const typing = e => e.target.matches?.('input,textarea,select,[contenteditable]');
  const quiet = b => { for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click']) b.addEventListener(t, e => e.stopPropagation()); return b; }; // or the game's panel under it reacts too
  const hash = name => { let h = 7; for (const c of name) h = Math.imul(h, 31) + c.charCodeAt(0) >>> 0; return h; }; // a steady number for a name

  // ---- Walking ----
  function walk(p, name) {
    const w = world(), g = window.__game;
    if (!w || !g) return toast('Load a game first');
    g.walk([Math.floor(p[0]), Math.floor(p[1])]);
    toast(`Walking to ${name}`);
    setTimeout(() => { if (!w.player.walk && !w.player.moving && Math.hypot(at(w.player)[0] - p[0], at(w.player)[1] - p[1]) > 3) toast(`No way to ${name} from here. Open the map (M) and click it there.`); }, 900);
  }
  const act = text => window.__game ? window.__game.act(text) : toast('Load a game first');
  function goQuest() {
    const w = world(), q = w && M.quest(w);
    if (!q) return toast(w ? "Your quest doesn't name a place or person I can find" : 'Load a game first');
    if (!q.to) return toast(`${q.name} is not on this level. Go through a door first.`);
    if (there(w, q)) return act(q.text); // already there: do the step, the game doesn't do it for you
    walk(q.to, q.name);
  }
  const there = (w, q) => q?.to && Math.hypot(at(w.player)[0] - q.to[0], at(w.player)[1] - q.to[1]) <= 3;
  let lastGoal = null;
  function questButtons() { // on the game's quest panel; added again whenever the game rebuilds it
    const title = document.querySelector('.quest-hud-title');
    if (!title || title.querySelector('.fh-go')) return;
    title.append(quiet(el('button', { className: 'small fh-go', textContent: '🚶 Take me there', title: 'Walk to the next step of your quest', onclick: goQuest })),
      quiet(el('button', { className: `small fh-auto${opt.autoQuest ? ' on' : ''}`, textContent: 'Auto', title: 'Walk to every new quest step by itself',
        onclick: e => { opt.autoQuest = !opt.autoQuest; lastGoal = null; e.target.classList.toggle('on', opt.autoQuest); toast(opt.autoQuest ? 'Auto-walk is on. You walk to each new quest step by yourself.' : 'Auto-walk is off'); refresh(); } })));
  }
  setInterval(() => {
    const w = world();
    questButtons();
    tidyLog(w);
    const go = document.querySelector('.fh-go');
    if (go && w) { const here = there(w, M.quest(w)); go.textContent = here ? '✔ Do it' : '🚶 Take me there'; go.title = here ? 'You are there. Do this step of your quest' : 'Walk to the next step of your quest'; }
    warnings(w);
    if (!w || !opt.autoQuest || w.paused || !window.__game) return;
    const q = M.quest(w), goal = q?.to && `${q.text}|${q.name}`;
    if (!goal || goal === lastGoal) return; // once for each new step, so walking somewhere else yourself is never undone
    lastGoal = goal;
    if (Math.hypot(at(w.player)[0] - q.to[0], at(w.player)[1] - q.to[1]) > 3) walk(q.to, q.name);
  }, 1000);

  // ---- Things the game changes quietly: a note while they are on ----
  const warn = el('div', { id: 'fh-warn', className: 'fx', hidden: true });
  document.body.append(warn);
  let hushed = '', perkTold = '';
  function warnings(w) {
    const hud = !document.querySelector('.game-root.hud-hidden'), clean = document.body.classList.contains('mm-clean');
    const text = !w || !opt.warn ? '' : w.heartbeatsOff ? 'The game master only answers when you do something. Press H to let it act on its own again.' : !hud && !clean ? 'The panels are hidden. Press U to show them again.' : '';
    warn.hidden = !text || text === hushed;
    if (!warn.hidden && warn.dataset.t !== text) { warn.dataset.t = text; warn.replaceChildren(text, quiet(el('button', { className: 'small', textContent: '✕', ariaLabel: 'Hide this note', onclick: () => { hushed = text; warn.hidden = true; } }))); }
    const perks = w && document.querySelector('.portrait-plus')?.dataset.tip; // the game's own small + on your portrait
    if (perks && perks !== perkTold) { perkTold = perks; toast(`${perks}. Press P to spend them.`); }
  }
  // "Remember this": a line from the story goes into the game's own notes, which the game master reads every turn
  const pin = quiet(el('button', { id: 'fh-pin', className: 'small fx', textContent: '📌', title: 'Remember this: the game master keeps it in mind', ariaLabel: 'Remember this', hidden: true }));
  document.body.append(pin);
  let pinned = null;
  document.addEventListener('mouseover', e => {
    const line = e.target.closest?.('.log-entries > .log-dialogue, .log-entries > .log-story');
    if (!line) { if (!e.target.closest?.('#fh-pin')) pin.hidden = true; return; }
    const r = line.getBoundingClientRect();
    pinned = line; pin.hidden = false; pin.style.left = `${r.right - 30}px`; pin.style.top = `${r.top}px`;
  });
  pin.onclick = () => {
    const w = world(), text = pinned?.textContent.replace(/^\[[^\]]*\]\s*/, '').slice(0, 300);
    if (!w || !text) return;
    if ((w.notes ??= []).some(n => n.text === text)) return toast('Already in your notes');
    w.notes.push({ label: 'Remember', text, pinned: true });
    pin.hidden = true;
    toast('The game master will remember this. Change or remove it in your journal (J) > Notes.');
  };

  // ---- Compass ----
  const bearing = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI; // clockwise from north; the world's y goes up
  function turned() { // how far the view is turned (Q and E), read from the N on the minimap
    const n = document.querySelector('.minimap-north')?.getBoundingClientRect(), m = document.querySelector('.minimap')?.getBoundingClientRect();
    return n && m ? Math.atan2(n.x + n.width / 2 - m.x - m.width / 2, m.y + m.height / 2 - n.y - n.height / 2) * 180 / Math.PI : 0;
  }
  const side = deg => ((deg % 360) + 540) % 360 - 180; // -180..180, 0 is the top of the screen
  const compass = el('div', { id: 'fh-compass', className: 'fx', hidden: true });
  document.body.append(compass);
  setInterval(() => {
    const w = world();
    compass.hidden = !w || !opt.compass || !!document.querySelector('.modal-backdrop,.modal');
    if (compass.hidden) return;
    const me = at(w.player), turn = turned(), q = M.quest(w);
    const marks = [['N', 0, 'north', 'North'], ['E', 90, '', 'East'], ['S', 180, '', 'South'], ['W', 270, '', 'West'],
      ...M.places(w).filter(p => p.icon !== '•').slice(0, 4).map(p => [p.icon, bearing(me, p.p), 'place', `${p.name}: ${M.toward(w, p.p)}`])];
    if (q?.to) marks.push(['★', bearing(me, q.to), 'quest', `${q.name}: ${q.where}`]);
    const shown = marks.map(([text, deg, cls, title]) => [text, Math.round(side(deg + turn)), cls, title]).map(m => m[2] === 'quest' ? [m[1] < -94 ? '◀★' : m[1] > 94 ? '★▶' : '★', Math.max(-94, Math.min(94, m[1])), m[2], m[3]] : m) // the star waits at the edge when your quest is behind you
      .filter(m => Math.abs(m[1]) <= 100), key = JSON.stringify(shown);
    if (compass.dataset.key === key) return; // unchanged: the tooltips stay up
    compass.dataset.key = key;
    compass.replaceChildren(...shown.map(([textContent, d, className, title]) => el('span', { textContent, className, title, style: `left:${50 + d / 2}%` })));
  }, 400);

  // ---- Things to do here: a wheel while R is held, a list after a short press ----
  const HERE = [[/\b(inn|tavern|pub|bar)\b/, 'Order a drink'], [/market|shop|store\b|stall|bazaar/, "Ask what's for sale"], [/chapel|church|temple|shrine|altar/, 'Say a prayer'], [/library|archive|school|academy|reading/, 'Read a book'],
    [/smith|forge\b|workshop|lab/, 'Ask if I can help with the work'], [/forest|wood\b|grove|garden|park|meadow/, 'Look for useful plants'], [/\bwell\b|spring|pond|lake|river|fountain/, 'Drink some water'], [/house|home|dorm|bunk|cottage|bedroom/, 'Rest for a while']];
  function ideas(w) { // [label, what to type or what to run]
    const me = at(w.player), far = e => Math.hypot(at(e)[0] - me[0], at(e)[1] - me[1]);
    const near = (type, max) => w.entities.filter(e => e.type === type && !e.dead && e.pos && e.name && far(e) < max).sort((a, b) => far(a) - far(b));
    const here = (M.where(w) ?? '').toLowerCase(), q = M.quest(w), idea = HERE.find(([r]) => r.test(here)), thing = near('object', 3)[0];
    return [...near('npc', 8).slice(0, 2).map(e => [`Talk to ${e.name}`, `say hello to ${e.name}`]),
      idea && [idea[1], idea[1]],
      q && (there(w, q) ? [`Quest: ${q.text.length > 34 ? q.text.slice(0, 32) + '…' : q.text}`, q.text] : q.to ? [`Walk to ${q.name}`, goQuest] : [`Ask where ${q.name} is`, `ask someone nearby where ${q.name} is`]),
      thing && [`Look at: ${thing.name}`, `look closely at the ${thing.name.toLowerCase()}`],
      ['Look around', 'look around'], ['Search the area', 'search the area carefully'], ['Rest a moment', 'rest for a moment']].filter(Boolean).slice(0, 6);
  }
  const wheel = el('div', { id: 'fh-wheel', className: 'fx', hidden: true });
  document.body.append(wheel);
  let mouse = [innerWidth / 2, innerHeight / 2], down = 0;
  window.addEventListener('pointermove', e => { mouse = [e.clientX, e.clientY]; }, true);
  const closeWheel = () => { wheel.hidden = true; };
  function openWheel() {
    const w = world();
    if (!w) return;
    const list = ideas(w), fit = (v, max, pad) => Math.max(pad, Math.min(max - pad, v));
    wheel.style.left = `${fit(mouse[0], innerWidth, 300)}px`;
    wheel.style.top = `${fit(mouse[1], innerHeight, 170)}px`;
    wheel.replaceChildren(el('b', { textContent: 'What can I do here?' }), ...list.map(([textContent, what], i) => {
      const a = -Math.PI / 2 + i * 2 * Math.PI / list.length;
      return el('button', { textContent, style: `left:${Math.round(Math.cos(a) * 190)}px;top:${Math.round(Math.sin(a) * 110)}px`, onclick: () => { closeWheel(); if (typeof what === 'function') what(); else act(what); } });
    }));
    wheel.hidden = false;
  }
  window.__helper = { ideas, openWheel, goQuest, walk, bearing, side };
  const free = e => opt.wheel && world() && !typing(e) && !e.ctrlKey && !e.altKey && !e.metaKey && !document.querySelector('.modal,#mod-menu,#fc-edit');
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !wheel.hidden) { e.stopPropagation(); return closeWheel(); }
    if (e.code !== 'KeyR' || !free(e)) return;
    e.stopPropagation();
    if (e.repeat) return;
    down = Date.now();
    if (wheel.hidden) openWheel(); else closeWheel();
  }, true);
  window.addEventListener('keyup', e => {
    if (e.code !== 'KeyR' || wheel.hidden || !down) return;
    const held = Date.now() - down;
    down = 0;
    const b = wheel.querySelector('button:hover');
    if (b) b.click(); else if (held > 350) closeWheel(); // held and let go beside the choices: never mind. A short press leaves it open to click
  }, true);
  window.addEventListener('pointerdown', e => { if (!wheel.hidden && !wheel.contains(e.target) && !e.target.closest?.('.fh-idea')) closeWheel(); }, true);
  setInterval(() => { // a light bulb beside "F7 Mods" opens the same list
    const chip = document.querySelector('#fc-f7');
    if (chip && !chip.querySelector('.fh-idea')) chip.lastElementChild.before(el('button', { className: 'small fh-idea', textContent: '💡', title: 'What can I do here? (R)', ariaLabel: 'What can I do here?', onclick: () => { mouse = [innerWidth / 2, innerHeight / 2]; if (wheel.hidden) openWheel(); else closeWheel(); } }));
  }, 1000);

  // ---- The story log: a color and a face for each speaker, and "talk only" ----
  // Only attributes and styles are set on the game's lines; their text is left alone, so the game can keep updating them.
  function tidyLog(w) {
    const box = document.querySelector('.log-controls');
    if (box && !box.querySelector('.fh-talk')) box.append(el('label', { className: 'log-autoscroll fh-talk', title: 'Show only what people say' },
      el('input', { type: 'checkbox', checked: opt.talkOnly, onchange: e => { opt.talkOnly = e.target.checked; document.body.classList.toggle('fh-talkonly', opt.talkOnly); } }), ' talk only'));
    if (!w) return;
    for (const d of document.querySelectorAll('.log-dialogue:not([data-fh])')) {
      d.dataset.fh = 'line';
      const name = d.textContent.replace(/^\[[^\]]*\]\s*/, '').match(/^(.+?)(?: \(to [^)]+\))?: /)?.[1];
      if (!name) continue;
      d.style.setProperty('--fh', name === w.player.name ? 'var(--accent)' : `hsl(${hash(name) % 360} 70% 68%)`);
      const e = opt.logFaces && w.entities.find(x => x.name === name);
      if (e) M.faceOf(e).then(u => { if (u) { d.style.setProperty('--fh-face', `url(${u})`); d.dataset.fh = 'face'; } });
    }
  }
  document.body.classList.toggle('fh-talkonly', opt.talkOnly);


  tab('Helpers', () => [
    el('h3', { textContent: 'Quests' }),
    el('div', { className: 'mm-row' }, el('button', { className: 'small', textContent: '🚶 Take me to my quest', onclick: goQuest })),
    check(opt, 'autoQuest', 'Auto-walk: go to every new quest step by yourself', () => { lastGoal = null; document.querySelector('.fh-auto')?.classList.toggle('on', opt.autoQuest); }),
    el('p', { className: 'mm-dim', textContent: 'The same two buttons are on the quest panel. Walk anywhere else and auto-walk waits for the next step.' }),
    el('h3', { textContent: 'On screen' }),
    check(opt, 'warn', 'Tell me while the game master is resting (H) or the panels are hidden (U)'),
    check(opt, 'compass', 'Compass with your quest star and places near you'),
    check(opt, 'wheel', '"What can I do here?" on the R key (hold it for a wheel) and the 💡 button'),
    check(opt, 'logFaces', 'Faces beside what people say in the story log', () => toast('New lines get faces from now on')),
    check(opt, 'talkOnly', 'Story log: show only what people say', () => { document.body.classList.toggle('fh-talkonly', opt.talkOnly); const c = document.querySelector('.fh-talk input'); if (c) c.checked = opt.talkOnly; }),
  ]);
  document.head.append(el('style', { textContent: `
.quest-hud-title{display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center}
.quest-hud-title .fh-go{margin-left:auto}
.quest-hud-title .small{padding:2px 8px;font-size:12px;border-radius:999px}
.fh-auto.on{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 28%,transparent)}
#fh-compass{left:50%;bottom:86px;width:340px;height:24px;margin-left:-170px;pointer-events:auto;overflow:hidden;border-radius:999px;background:linear-gradient(90deg,transparent,#10131bb8 18%,#10131bb8 82%,transparent)}
#fh-compass[hidden],#fh-wheel[hidden],#fh-warn[hidden],#fh-pin[hidden]{display:none}
#fh-warn{left:50%;top:92px;translate:-50% 0;display:flex;gap:8px;align-items:center;pointer-events:auto;padding:5px 6px 5px 14px;border-radius:999px;background:var(--panel);color:var(--text);border:1px solid #e0b34d;font:13px var(--ui-font);max-width:80vw;z-index:40}
#fh-warn button,#fh-pin{border-radius:999px;padding:1px 7px}
#fh-pin{pointer-events:auto;z-index:60;opacity:.85}#fh-pin:hover{opacity:1}
.brain-thinking::after{content:"The game master is thinking…";position:absolute;left:50%;top:100%;translate:-50% 2px;white-space:nowrap;padding:3px 12px;border-radius:999px;background:var(--panel);color:var(--text);border:1px solid var(--border);font:13px var(--ui-font)}
body:has(.brain-thinking) #fh-warn{display:none}
#fh-compass span{position:absolute;top:50%;translate:-50% -50%;font:600 13px var(--ui-font);color:#cfd6e6;cursor:default;transition:left .3s}
#fh-compass .north{color:#ff8f8f}#fh-compass .quest{color:#ffd34d;font-size:18px;z-index:1}#fh-compass .place{font-size:14px}
#fh-wheel{width:0;height:0;pointer-events:auto;z-index:99990}
#fh-wheel b{position:absolute;translate:-50% -50%;white-space:nowrap;padding:6px 14px;border-radius:999px;background:var(--panel);color:var(--text);border:1px solid var(--border);font:600 13px var(--ui-font)}
#fh-wheel button{position:absolute;translate:-50% -50%;white-space:nowrap;border-radius:999px;padding:8px 16px;box-shadow:0 6px 22px #0009}
#fh-wheel button:hover{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 30%,var(--panel))}
.log-dialogue[data-fh]{border-left:3px solid var(--fh,transparent);padding-left:7px;margin:3px 0}
.log-dialogue[data-fh=face]{background:var(--fh-face) no-repeat 7px 3px/26px 26px;padding-left:40px;min-height:32px;flex-shrink:0;box-sizing:border-box}
body.fh-talkonly .log-entries>:not(.log-dialogue){display:none}
@media(prefers-reduced-motion:reduce){#fh-compass span{transition:none}}` }));
})();
