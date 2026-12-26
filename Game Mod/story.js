// The story so far as a page you can read: who said what, by day, with faces, filters and a search. The game's own log gets colored names.
(() => {
  // ---- Which kind of line is it? (pure, tested in test_mod.mjs) ----
  const KINDS = { talk: '💬 Talk', story: '📖 Story', dice: '🎲 Dice', quest: '❗ Quests and events', fight: '⚔ Fights', thing: '🎒 Things and changes' };
  function kindOf(l) {
    const key = l.key ?? '';
    if (['debug', 'gm', 'system'].includes(l.type)) return null;
    if (l.type === 'dialogue' || l.type === 'ooc' || /^sim\.action\.echo/.test(key) || l.text.startsWith('> ')) return 'talk';
    if (l.type === 'roll' || l.roll) return 'dice';
    if (/^sim\.(quest|calendar|thread)/.test(key)) return 'quest';
    if (/^sim\.(death|damage|combat|hit|attack|hurt)/.test(key) || /\b(takes? \d+ damage|\d+ HP)\b/i.test(l.text)) return 'fight';
    return ['story', 'flavor'].includes(l.type) ? 'story' : 'thing';
  }
  const strip = l => l.params?.text ?? l.text.replace(/^[^:"]{0,90}: ?"/, '').replace(/"$/, ''); // what was said, without who said it
  /** The older talk the mod kept, then the game's own log, which only holds the last 800 lines: [{ t, kind, who, to, text, place }] */
  function lines(w, talk) {
    const log = w.log ?? [], from = log[0]?.t ?? Infinity;
    const old = talk.filter(l => l.t < from && l.t <= w.gameTimeSecs).map(l => ({ t: l.t, kind: l.type === 'dialogue' ? 'talk' : 'story', who: l.name, text: strip(l), place: l.place }));
    return [...old, ...log.map(l => {
      const kind = kindOf(l);
      if (!kind || l.key === 'game.log.loaded') return null;
      const mine = l.text.startsWith('> ') || /^sim\.action\.echo/.test(l.key ?? '');
      return { t: l.t, kind, who: mine ? w.player.name : l.type === 'dialogue' ? l.params?.name : undefined, to: l.params?.target, text: mine ? l.params?.text ?? l.text.slice(2) : l.type === 'dialogue' ? strip(l) : l.text };
    }).filter(Boolean)];
  }
  window.__storyRules = { kindOf, lines };
  if (!window.__modMenu?.sheet) return; // the test only needs what's above

  const S = window.__sceneImages, { el, check, options, sheet } = window.__modMenu, { toast, guard } = S;
  const opt = options({ logColors: true });
  const world = () => window.__play?.world?.player && document.querySelector('.game-root') ? window.__play.world : null;
  const hour = t => `${String(Math.floor(t % 86400 / 3600)).padStart(2, '0')}:${String(Math.floor(t % 3600 / 60)).padStart(2, '0')}`, day = t => Math.floor(t / 86400) + 1;
  let page = null;
  function open(who = '') {
    const w = world(), P = window.__people;
    if (!w) return toast('Load a game first');
    page?.close();
    const all = lines(w, window.__extras.mem.talk), by = new Map([...P.everyone(w), w.player].flatMap(e => [...(e.formerNames ?? []), e.name].map(n => [n, e]))), off = new Set(['dice', 'thing']);
    let person = who, shown = [];
    for (const l of all) for (const k of ['who', 'to']) if (by.has(l[k])) l[k] = by.get(l[k]).name; // someone you renamed
    const count = new Map();
    for (const l of all) if (l.who && l.who !== w.player.name) count.set(l.who, (count.get(l.who) ?? 0) + 1);
    const find = el('input', { type: 'search', placeholder: 'Find a word', ariaLabel: 'Find a word in the story', oninput: () => show() });
    const whoBox = el('select', { ariaLabel: 'Who', onchange: e => { person = e.target.value; show(); } }, el('option', { value: '', textContent: 'Everyone' }), ...[...count].sort((a, b) => b[1] - a[1]).map(([n, c]) => el('option', { value: n, textContent: `${n} (${c})` })));
    whoBox.value = count.has(person) ? person : person = '';
    const copy = el('button', { className: 'small', textContent: '⧉ Copy', title: 'Copies what you see here as text', onclick: () => navigator.clipboard.writeText(text()).then(() => toast('Copied'), () => toast("Couldn't copy it")) });
    const chips = el('div', { className: 'fo-chips' }), list = el('div', { className: 'fy-page' });
    const text = () => { let d; return shown.map(l => `${d !== day(l.t) ? `${d ? '\n' : ''}Day ${d = day(l.t)}\n` : ''}[${hour(l.t)}] ${l.who ? `${l.who}: ` : ''}${l.text}`).join('\n'); };
    function show() {
      const word = find.value.trim().toLowerCase();
      chips.replaceChildren(...Object.entries(KINDS).map(([k, label]) => el('button', { className: `small${off.has(k) ? '' : ' mm-on'}`, textContent: label, ariaPressed: !off.has(k), onclick: () => { if (off.has(k)) off.delete(k); else off.add(k); show(); } })));
      shown = all.filter(l => !off.has(l.kind) && (!person || l.who === person || l.to === person) && (!word || `${l.who ?? ''} ${l.text}`.toLowerCase().includes(word)));
      const out = [];
      let d, last;
      for (const l of shown.slice(-1500)) {
        if (d !== day(l.t)) { out.push(el('h3', { textContent: `Day ${d = day(l.t)}` })); last = null; }
        const more = last && last.who && last.who === l.who && l.t - last.t < 600, e = by.get(l.who);
        const row = el('div', { className: `fy-line fy-${l.kind}${l.who === w.player.name ? ' fy-me' : ''}${more ? ' fy-more' : ''}` }, el('time', { textContent: hour(l.t) }),
          l.who && !more ? P.face(e, l.who) : el('span'),
          el('p', {}, l.who && !more ? el('b', { textContent: l.who, title: 'Who is this?', onclick: () => { if (e && e !== w.player) { page.close(); P.open(l.who); } } }) : null, l.who && !more && l.to && l.to !== w.player.name && l.to !== l.who ? el('small', { textContent: ` to ${l.to}` }) : null, l.text));
        if (l.who) row.style.setProperty('--h', P.hue(l.who));
        out.push(row);
        last = l;
      }
      list.replaceChildren(...out, shown.length ? '' : el('p', { className: 'mm-dim', textContent: 'Nothing like that in the story yet.' }));
      page.body.scrollTop = word ? 0 : 1e9;
    }
    page = sheet('The story so far', 'fy-sheet', el('div', { className: 'fo-top' }, el('div', { className: 'fy-tools' }, find, whoBox, copy), chips), list);
    page.box.addEventListener('close', () => { page = null; });
    show();
  }
  window.__story = { open };

  // ---- The game's own log: names in their color, and a button that opens the page ----
  const STEPS = 8, paint = globalThis.Highlight && globalThis.CSS?.highlights ? Array.from({ length: STEPS }, (_, i) => { const h = new Highlight(); CSS.highlights.set(`fy-${i}`, h); return h; }) : null; // colors text without touching what the game drew
  setInterval(guard(() => {
    const box = world() && document.querySelector('.hud-log');
    if (!box) return;
    const bar = box.querySelector('.log-controls');
    if (bar && !bar.querySelector('.fy-open')) bar.append(el('button', { className: 'fy-open small', textContent: '📖', title: 'The story so far: read it, search it, copy it', ariaLabel: 'The story so far', onclick: () => open() }));
    if (!paint) return;
    for (const h of paint) h.clear();
    if (!opt.logColors) return;
    const names = new Set(world().entities.filter(e => e.type === 'npc' || e.type === 'player').map(e => e.name));
    for (const d of box.querySelectorAll('.log-dialogue')) {
      const node = [...d.childNodes].findLast(n => n.nodeType === 3), said = node?.data.match(/^(.{1,80}?)(?= \(|:)/)?.[1];
      if (!said || !names.has(said)) continue;
      const r = new Range();
      r.setStart(node, 0); r.setEnd(node, said.length);
      paint[Math.floor(window.__people.hue(said) / 360 * STEPS)].add(r);
    }
  }), 700);
  window.__story.ui = () => check(opt, 'logColors', "Everyone's name has its own color in the story log");
  document.head.append(el('style', { textContent: `
${Array.from({ length: STEPS }, (_, i) => `::highlight(fy-${i}){color:hsl(${i * 360 / STEPS + 20} 75% 74%)}`).join('\n')}
.fy-tools{display:flex;gap:8px;flex-wrap:wrap}.fy-tools input{flex:1;min-width:160px}
.fy-page{max-width:780px;margin:0 auto}
.fy-page h3{margin:18px 0 8px;text-align:center;color:var(--accent)}
.fy-line{--s:42px;display:grid;grid-template-columns:44px 42px 1fr;gap:10px;align-items:start;padding:7px 0}
.fy-line time{opacity:.45;font-size:12px;padding-top:4px;text-align:right}
.fy-line p{margin:0;line-height:1.5}
.fy-line b{display:block;color:hsl(var(--h) 75% 74%);cursor:pointer}.fy-line b:has(+small){display:inline}.fy-line small{opacity:.6;margin-right:6px}
.fy-more{padding-top:0}.fy-me b{cursor:default}
.fy-talk p{padding:7px 12px;border-radius:4px 12px 12px;background:var(--bg2)}.fy-me p{background:color-mix(in srgb,var(--accent) 16%,var(--bg2))}
.fy-story p{font-style:italic;opacity:.88}
:is(.fy-quest,.fy-dice,.fy-thing,.fy-fight) p{font-size:14px;opacity:.75}
.fy-fight p{color:#ff9c8c;opacity:1}
.fy-open{margin-left:auto}` }));
})();
