// Names that don't repeat, and a window with everyone you've met: where they are, what they remember, and a new name if you want one.
(() => {
  // ---- Names (pure, tested in test_mod.mjs) ----
  const NUMBERED = / \d+$/, TITLES = /^(?:the|a|an|of|old|young|little|big|sir|lady|lord|dame|mr|mrs|ms|miss|master|mister|madam|captain|commander|sergeant|dean|doctor|dr|professor|instructor|father|mother|brother|sister|king|queen|prince|princess|elder|matron|baron|baroness|count|countess|duke|duchess|von|van|de|der|la|le|el|al)$/i;
  const parts = name => name.split(/[\s,]+/).filter(p => p.length > 1 && !TITLES.test(p) && /^\p{Lu}/u.test(p)); // the words that make someone's name
  // Names AI writers reach for in every story, whatever the world
  const WORN = 'Elara, Lyra, Mira, Kael, Kaelen, Aria, Elias, Finn, Rowan, Silas, Wren, Bram, Thorne, Voss, Vance, Vale, Blackwood, Ashford, Thornwood, Nightshade, Stormwind, Ironhand';
  const deal = (letters, random) => { const a = [...letters]; for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(random() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; };
  const LETTERS = 'AABCCDDEEFGGHHIIJJKLLMMNNOOPPRRSSTTUVWYZ'; // rare letters are rare in real names too
  const some = (n, random) => [...new Set(deal(LETTERS, random))].slice(0, n);
  /** What the game asks the AI, with better rules for names. used: names that are taken, the newest first. */
  function better(path, text, used, random = Math.random) {
    const file = path.split('/').pop(), taken = used.slice(0, 70).join(', ');
    const rules = n => `- Every name fits where that person comes from: the cultures, languages and era of this world, not one fantasy mix for all. Vary the length and the sound, plain names next to rare ones. Family shares a last name; nobody else shares a first or a last name
- Names already in the world text stay exactly as they are. For new people don't use the names every story uses (${WORN})${taken ? `, or any of these: ${taken}` : ''}
- Where the language allows it, new first names begin with these letters, in this order: ${some(n, random).join(', ')}\n`;
    if (file === 'gen_world_grid.txt') return text.replace(/^(?=- Each character: unique full name)/m, () => rules(16));
    if (file === 'gen_region_populate.txt') return text.replace(/^(?=- "npcs": )/m, () => rules(5));
    if (file === 'header_spawning.txt') { const [a, b] = some(2, random); return text.replace('"name":"unique full name"', () => `"name":"unique full name that fits this world, first name with ${a} or ${b}"`); }
    return text;
  }
  /** Names that more than one person has: [[name, [people]]]. Families share a last name, so only first names count. */
  function doubles(people) {
    const by = Map.groupBy(people, e => parts(e.name)[0]);
    return [...by].filter(([n, list]) => n && list.length > 1);
  }
  const TEXT = /^(description|physicalDescription|summary|text|premise|stakes|successOutcome|failureOutcome|missedConsequence|memory|mindset|title|worldBackground|memorySummary)$/, esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  /** Gives e a new name everywhere the AI reads: the world's texts, memories, quests and notes. all: everyone, you too.
   *  Gives the number of texts it changed, or null if somebody would seem older or younger because of it: then nothing changes. */
  function rename(w, all, e, name, young = () => false) {
    const old = e.name, a = parts(old), b = parts(name), others = new Set(all.filter(x => x !== e).flatMap(x => parts(x.name))), spots = [], things = new Set(), seen = new Set();
    const walk = o => {
      if (!o || typeof o !== 'object' || ArrayBuffer.isView(o) || seen.has(o)) return;
      seen.add(o);
      if (typeof o.name === 'string' && o.type !== 'npc' && o.type !== 'player') things.add(o.name);
      for (const k of Object.keys(o)) if (typeof o[k] !== 'string') walk(o[k]); else if (TEXT.test(k)) spots.push([o, k]);
    };
    for (const k of ['worldBackground', 'memorySummary']) if (w[k]) spots.push([w, k]);
    for (const k of ['notes', 'quests', 'threads', 'calendar', 'regions', 'entities', 'unbounded']) walk(w[k]);
    const was = spots.map(([o, k]) => o[k]), text = was.join('\n'), whole = (words, flags) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.map(esc).join('|')})(?![\\p{L}\\p{N}])`, flags);
    const swaps = new Map([[old, name]]);
    const alone = (x, y) => { if (x && y && x !== old && !others.has(x) && !whole([x.toLowerCase()], 'u').test(text)) swaps.set(x, y); }; // also just "Bram", unless someone else is called that, or it's a word like "stone"
    alone(a[0], b[0]);
    if (a.length > 1 && b.length > 1) alone(a.at(-1), b.at(-1));
    const any = whole([...swaps.keys()], 'u');
    for (const t of things) if (!swaps.has(t) && any.test(t)) swaps.set(t, t); // "Bram's Forge" keeps its name, so it's still found
    const every = whole([...swaps.keys()].sort((x, y) => y.length - x.length), 'gu'), ages = all.map(young);
    let count = 0;
    spots.forEach(([o, k], i) => { const t = was[i].replace(every, m => swaps.get(m)); if (t !== was[i]) { o[k] = t; count++; } });
    e.name = name;
    if (all.some((x, i) => young(x) !== ages[i])) { spots.forEach(([o, k], i) => { o[k] = was[i]; }); e.name = old; return null; }
    e.formerNames = [...new Set([...e.formerNames ?? [], old])].filter(n => n !== name); // the game still knows who is meant by the old name
    e.lockName = true;
    return count;
  }
  window.__names = { better, doubles, rename, parts };
  if (!window.__modMenu?.sheet) return; // the test only needs what's above

  const S = window.__sceneImages, { el, check, options, refresh, tab, sheet, toggle } = window.__modMenu, { toast, guard } = S, M = window.__map;
  const opt = options({ betterNames: true, showThoughts: false, bigWorld: false });
  const world = () => window.__play?.world?.player && document.querySelector('.game-root') ? window.__play.world : null;
  const everyone = w => window.__loop.all(w, 'entities').filter(e => e.type === 'npc' && !NUMBERED.test(e.name) && !S.animal(e));

  // Names in your other worlds, so a new one doesn't get the same people again
  const KEEP = 'storybrush-names';
  let known = {};
  try { known = JSON.parse(localStorage.getItem(KEEP)) ?? {}; } catch { }
  const note = (key, people) => {
    const names = [...new Set(people.flatMap(e => parts(e.name)))].slice(-120);
    if (JSON.stringify(known[key]?.names) === JSON.stringify(names)) return;
    known[key] = { at: Date.now(), names };
    for (const k of Object.keys(known).sort((a, b) => known[b].at - known[a].at).slice(8)) delete known[k];
    S.put(KEEP, JSON.stringify(known));
  };
  setInterval(guard(() => { const w = world(); if (w) note(`${w.scenarioName}|${w.rngSeed}`, everyone(w)); }), 20000);
  window.__prompt = guard((path, text) => {
    if (!opt.betterNames || !/gen_world_grid|gen_region_populate|header_spawning/.test(path)) return;
    const w = world(), here = w ? everyone(w).flatMap(e => parts(e.name)) : [];
    if (path.includes('header_spawning')) { let s = (w ? everyone(w).length : 0) * 7919 + 1; return better(path, text, [], () => (s = s * 16807 % 2147483647) / 2147483647); } // the same letters until somebody new comes, so the AI can reuse what it has read already
    const used = [...new Set([...here, ...Object.values(known).sort((a, b) => b.at - a.at).flatMap(k => k.names)])];
    return better(path, text, used);
  });

  // ---- The people window ----
  const hue = name => { let h = 7; for (const c of name) h = Math.imul(h, 31) + c.charCodeAt(0) >>> 0; return h % 360; };
  function face(e, name = e?.name ?? '?') { // their portrait, or the first letter of their name
    const box = el('span', { className: 'fo-face', textContent: (parts(name)[0] ?? name)[0] });
    box.style.setProperty('--h', hue(name));
    if (e) M.faceOf(e).then(u => { if (u) box.replaceChildren(el('img', { src: u, alt: '' })); }, () => {});
    return box;
  }
  const FEEL = { hostile: ['⚔ Wants to fight you', 'bad'], skittish: ['Runs from strangers', ''], follower: ['Travels with you', 'good'] };
  const now = (w, e) => {
    if (e.dead) return 'Dead';
    const doing = e.activity?.asleep ? 'asleep' : e.activity?.label ?? e.activity?.text, h = w.gameTimeSecs % 86400 / 60, m = t => { const [a, b] = t.split(':').map(Number); return a * 60 + (b || 0); };
    const slot = (e.schedule ?? []).find(s => s.start && s.end && (m(s.start) <= m(s.end) ? h >= m(s.start) && h < m(s.end) : h >= m(s.start) || h < m(s.end)));
    return [doing, slot && `${{ work: 'at work', sleep: 'time to sleep', leisure: 'free time' }[slot.role] ?? slot.role}, ${slot.location}`].filter(Boolean).join(' · ');
  };
  const chips = (list, on, set) => el('div', { className: 'fo-chips' }, ...list.filter(Boolean).map(([id, label]) => el('button', { className: `small${on === id ? ' mm-on' : ''}`, textContent: label, ariaPressed: on === id, onclick: () => set(id) })));
  let open = null;
  function people(who = '', filter = who ? 'all' : 'met') {
    const w = world();
    if (!w) return toast('Load a game first');
    open?.close();
    const mem = window.__extras.mem, near = e => w.entities.includes(e), team = new Set(w.followerIds ?? []);
    const top = el('div', { className: 'fo-top' }), list = el('div', { className: 'fo-people' }), find = el('input', { type: 'search', value: who, placeholder: 'Name, place, job or anything they remember', ariaLabel: 'Find someone', oninput: () => show() });
    function card(e) {
      const met = mem.met[e.name], here = near(e) && e.pos, feel = FEEL[team.has(e.id) ? 'follower' : e.hostile ? 'hostile' : e.stance], go = f => () => { open.close(); f(); };
      const spot = here ? M.toward(w, [e.pos[0] + .5, e.pos[1] + .5]) : 'far away';
      const place = here && w.regions.filter(r => r.name && e.pos[0] >= r.position[0] && e.pos[1] >= r.position[1] && e.pos[0] < r.position[0] + r.size[0] && e.pos[1] < r.position[1] + r.size[1]).sort((a, b) => a.size[0] * a.size[1] - b.size[0] * b.size[1])[0]?.name;
      const said = mem.talk.findLast(t => t.name === e.name);
      const name = el('b', { textContent: e.name }), edit = el('button', { className: 'small', textContent: '✎', title: 'Give them another name', ariaLabel: `Rename ${e.name}`, onclick: () => {
        const box = el('input', { type: 'text', value: e.name, maxLength: 60, ariaLabel: 'New name' }), done = () => call(w, e, box.value.trim()) && show();
        box.onkeydown = x => { if (x.key === 'Enter') done(); };
        name.replaceWith(box); edit.replaceWith(el('button', { className: 'small', textContent: 'Save', onclick: done })); box.select();
      } });
      return el('article', { className: `fo-card${e.dead ? ' gone' : ''}` }, face(e), el('div', {},
        el('div', { className: 'fo-name' }, name, edit, feel ? el('span', { className: `fo-tag ${feel[1]}`, textContent: feel[0] }) : null, e.merchant ? el('span', { className: 'fo-tag', textContent: '🛒 Shop' }) : null),
        el('p', { textContent: e.description ?? '' }),
        el('p', { className: 'mm-dim', textContent: [`📍 ${[place, spot].filter(Boolean).join(', ')}`, now(w, e)].filter(Boolean).join(' · ') }),
        e.memory ? el('p', { className: 'fo-mem' }, el('i', { textContent: 'Remembers: ' }), e.memory) : null,
        opt.showThoughts && e.mindset ? el('p', { className: 'fo-mem' }, el('i', { textContent: 'Wants: ' }), e.mindset) : null,
        said ? el('p', { className: 'fo-mem' }, el('i', { textContent: 'Last said: ' }), `“${said.text.replace(/^[^:]{0,80}: ?"?|"$/g, '')}”`) : null,
        el('div', { className: 'mm-row' },
          here && !e.dead ? el('button', { className: 'small', textContent: '🚶 Walk there', onclick: go(() => window.__helper.walkTo(e)) }) : null,
          here && !e.dead ? el('button', { className: 'small', textContent: 'Follow', onclick: go(() => window.__helper.follow(e)) }) : null,
          said ? el('button', { className: 'small', textContent: 'What we talked about', onclick: go(() => window.__story.open(e.name)) }) : null,
          met ? el('small', { className: 'mm-dim', textContent: `Last talked day ${Math.floor(met.t / 86400) + 1}${met.place ? `, ${met.place}` : ''}` }) : null)));
    }
    function show() {
      const all = everyone(w), word = find.value.trim().toLowerCase(), twice = doubles(all.filter(e => !e.dead)), twin = new Set(twice.flatMap(([, l]) => l));
      const isMet = e => mem.met[e.name] || team.has(e.id) || e.memory, pass = { met: isMet, near: e => near(e) && !e.dead, all: () => true, twice: e => twin.has(e) }[filter] ?? isMet;
      const text = e => [e.name, e.description, e.memory, ...(e.schedule ?? []).map(s => s.location), ...(e.formerNames ?? [])].join(' ').toLowerCase();
      const me = w.player.pos, far = e => near(e) && e.pos ? Math.hypot(e.pos[0] - me[0], e.pos[1] - me[1]) : 1e9;
      const hits = all.filter(e => pass(e) && (!word || text(e).includes(word))).sort((a, b) => filter === 'twice' ? parts(a.name)[0].localeCompare(parts(b.name)[0]) : !!a.dead - !!b.dead || (filter === 'met' ? (mem.met[b.name]?.t ?? 0) - (mem.met[a.name]?.t ?? 0) : 0) || far(a) - far(b));
      top.replaceChildren(find, chips([['met', `Met (${all.filter(isMet).length})`], ['near', 'Around here'], ['all', 'Everyone'], twice.length && ['twice', `Same first name (${twice.length})`]], filter, f => { filter = f; show(); }),
        el('label', { className: 'mm-check' }, el('input', { type: 'checkbox', checked: opt.showThoughts, onchange: x => { opt.showThoughts = x.target.checked; show(); } }), 'Show what they want (can spoil secrets)'));
      list.replaceChildren(...hits.slice(0, 80).map(card), hits.length ? hits.length > 80 ? el('p', { className: 'mm-dim', textContent: `80 of ${hits.length} are shown. Search to find the others.` }) : '' : el('p', { className: 'mm-dim', textContent: filter === 'met' && !word ? 'Nobody yet. Talk to someone, and they show up here.' : 'Nobody like that.' }));
    }
    open = sheet('People', 'fo-sheet', top, list);
    open.box.addEventListener('close', () => { open = null; });
    show();
    find.focus();
  }
  function call(w, e, name) {
    if (!name || name === e.name) return true;
    const all = window.__loop.all(w, 'entities').filter(x => x.type === 'npc' || x.type === 'player'), old = e.name, mem = window.__extras.mem;
    if (all.some(x => x !== e && x.name.toLowerCase() === name.toLowerCase())) return toast(`Somebody is already called ${name}`), false;
    if (S.kids(old)) return toast("A name that says how old someone is can't be changed"), false;
    if (rename(w, all, e, name, S.isYoung) === null) return toast('That name would change how old someone seems. Pick another one.'), false; // a child stays a child, whatever they're called
    for (const k of ['met', 'pals']) if (mem[k]?.[old]) { mem[k][name] = mem[k][old]; delete mem[k][old]; }
    mem.talk = mem.talk.map(t => t.name === old ? { ...t, name } : t);
    window.__extras.save();
    window.__play.onWorldChanged?.();
    toast(`${old} is now called ${name}`);
    return true;
  }
  // ---- Big world mode: people far away take their turn every eighth time, with a longer step, so they get just as far ----
  // The game also keeps everyone from standing on each other, by comparing each person with every other one. Only the ones close to you need that.
  let turnAt = -1, turnNo = 0, nth = 0, reach = 30;
  const close = window.__close = (w, e) => {
    if (!opt.bigWorld || !e.pos) return true;
    if (w.activeRealSecs !== turnAt) { turnAt = w.activeRealSecs; turnNo++; nth = 0; reach = Math.max(26, (window.__vivScene?.cameras?.main.worldView.width ?? 0) / 32 * .6); } // never someone you can see
    const p = w.player.pos;
    return Math.abs(e.pos[0] - p[0]) < reach && Math.abs(e.pos[1] - p[1]) < reach;
  };
  window.__turn = (w, e, secs) => {
    if (close(w, e) || e.aggroAt || e.actionQueue?.length) return 1;
    nth++;
    return (turnNo + nth) % 8 ? 0 : Math.max(1, Math.min(8, .25 / secs));
  };
  window.__people = { open: people, face, chips, hue, everyone };

  tab('People', () => [
    el('p', { textContent: 'Everyone you have met: where they are, what they remember of you and what they said last. You can give them another name there too.' }),
    el('div', { className: 'mm-row' }, el('button', { textContent: '👥 Open the people window', onclick: () => { toggle(); people(); } }), el('button', { textContent: '📖 Open the story so far', onclick: () => { toggle(); window.__story.open(); } })),
    el('h3', { textContent: 'Names' }),
    check(opt, 'betterNames', 'Better names for new people'),
    el('p', { className: 'mm-dim', textContent: "The AI likes to call everyone Elara, Kael or Voss. This tells it which names are taken, here and in your other worlds, and to use names that fit where people come from. Uses no extra AI turns. People who already have a name keep it." }),
    el('h3', { textContent: 'Big world mode' }),
    check(opt, 'bigWorld', 'Let people far away take it slower'),
    el('p', { className: 'mm-dim', textContent: (n => `For worlds with hundreds of people, where the game gets slow. People you can't see move in fewer, longer steps. Everyone near you is as lively as ever. ${n ? `Your world has ${n} people, so ${n < 200 ? "you don't need it yet." : 'it can help you.'}` : ''}`)(world()?.entities.filter(e => e.type === 'npc' && !e.dead).length) }),
  ]);
  document.head.append(el('style', { textContent: `
.fo-top{display:grid;gap:8px;position:sticky;top:-14px;margin:-14px -18px 10px;padding:14px 18px 8px;background:var(--panel);z-index:3;border-bottom:1px solid var(--border)}
.fo-chips{display:flex;flex-wrap:wrap;gap:6px}.fo-chips button{border-radius:999px}.fo-chips .mm-on{background:var(--accent);color:var(--bg)}
.fo-people{display:grid;grid-template-columns:repeat(auto-fill,minmax(380px,1fr));gap:10px}
.fo-card{display:grid;grid-template-columns:76px 1fr;gap:12px;padding:10px;border:1px solid var(--border);border-radius:10px;background:var(--bg2)}
.fo-card.gone{opacity:.55}.fo-card p{margin:3px 0}
.fo-face{display:grid;place-items:center;width:var(--s,76px);height:var(--s,76px);border-radius:10px;overflow:hidden;background:hsl(var(--h) 32% 28%);color:hsl(var(--h) 70% 85%);font-size:calc(var(--s,76px)*.45);flex:none}
.fo-face img{width:100%;height:100%;object-fit:cover;object-position:50% 15%}
.fo-name{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.fo-name b{font-size:17px;color:var(--accent)}
.fo-tag{padding:0 8px;border:1px solid var(--border);border-radius:999px;font-size:12px}.fo-tag.bad{color:#ff8f7d;border-color:#ff8f7d}.fo-tag.good{color:#7ddc9c;border-color:#7ddc9c}
.fo-mem{font-size:14px;opacity:.9}.fo-mem i{opacity:.65}` }));
})();
