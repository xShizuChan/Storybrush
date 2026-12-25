// World art: redraws the things in the world (barrels, beds, trees) through the bridge and swaps the floors for painted ones.
// The game's own pictures are never touched; the installer lets the game ask here first. New pictures are kept in forge-art/props/.
(() => {
  const { toast, OFFLINE, bridge, turn, making, online, isYoung, refusal, look: looks, full, who, ADULT, down, put } = window.__sceneImages;
  const { el, check, pick, options, refresh, tab } = window.__modMenu;
  const store = window.vivarium, DIR = 'forge-art/props/';
  const opt = options({ props: 'Anime', floors: 'Painted', noGlow: true, propsAuto: true, items: true, progress: 'Small', speed: 'Easy on my PC', portraits: null });
  // ids: thing id -> { style: file }; made: what it looks like -> file, so the same barrel in another world is ready at once.
  // packs: style, name and size -> file, from an art file someone shared; used when there's no exact match.
  const { ids = {}, made = {}, packs = {} } = JSON.parse(localStorage.getItem('forge-props') || '{}');
  const save = () => put('forge-props', JSON.stringify({ ids, made, packs }));
  const world = () => window.__sceneImages.world;
  if (typeof opt.progress === 'boolean') opt.progress = opt.progress ? 'Small' : 'Off'; // from before there was a small one

  // While this art is on, the game doesn't draw its own version of the same thing: two styles would swap in front of you,
  // and both want the graphics card. Without the helper the game draws as usual. Asked by the game before it draws something.
  const held = new Set(), wanted = new Set(); // ids with no picture at all yet; items the game tried to show
  window.__artHold = async e => {
    if (e.world || opt.props === 'Original' || !opt.propsAuto || !(e.type === 'sprite' || e.type === 'item' && opt.items) || document.querySelector('.editor-footer-note')) return false;
    wanted.delete(e.ownerId); // that was the game checking, not a window showing it
    if (!await online()) return false;
    held.add(e.ownerId);
    return true;
  };
  // Portraits and perk icons: the game asks for one, this draws it, so they match the rest of the art.
  const faces = () => opt.props !== 'Original' && (opt.portraits ?? true);
  const redo = new Map(); // pictures being replaced -> called when that's over
  window.__artMake = async e => {
    if (e.type !== 'portrait' && e.type !== 'perk') return null;
    const over = redo.get(e.ownerId);
    try {
      const pic = await drawFace(e);
      if (pic || !over || !faces()) return pic;
    } finally { over?.(); }
    throw new Error('left as it was'); // it has a picture already, so the game's service isn't asked for another
  };
  async function drawFace(e) {
    if (e.world || !faces() || !await online()) return null;
    const p = e.subject;
    if (e.type === 'perk') return ask('perk', `${p.name}, ${looks(p) || p.description || ''}`);
    const of = world()?.entities.find(x => x === p || x.npcTemplate === p), c = window.__spriteCatalog?.[of?.stockSprite ?? of?.animationId], text = looks(p);
    const safe = isYoung(p) || !!of && isYoung(of), whole = full(of ?? p, text, safe ? '' : undefined, safe); // someone young: never with the names of what they wear
    if (safe && ADULT.test(`${text}, ${whole}`)) {
      const why = refusal(of && isYoung(of) ? of : p, `${text}, ${whole}`);
      if (e.force && !redoing) toast(`Not drawn: ${why}`); // asked for by hand
      throw new Error(why);
    }
    if (!p.gender || c?.quadruped || c?.body === 'animal') return ask('animal', `${p.name}, ${text}`, safe);
    return ask('portrait', safe ? `${p.gender}, ${whole}` : `${who(of ?? p)}, ${whole}`, safe);
  }
  async function ask(kind, text, safe = false) {
    const res = await bridge('/art', { kind, safe, text });
    return res.ok ? res.blob() : null;
  }
  // Pictures the game made before (always 256 by 256) get a new one: the nearest people first, then your perks.
  // Pictures the player picked themselves have other sizes and stay.
  const seen = new Set();
  let redoing = false;
  async function nextOld() {
    const w = world(), me = w?.player?.pos;
    if (!me || !faces() || !window.__artRead || !window.__artFace) return null;
    const far = e => Math.hypot(e.pos[0] - me[0], e.pos[1] - me[1]), perks = [], walk = p => { if (p?.id) perks.push({ e: p, id: p.id, type: 'perk' }); p?.children?.forEach(walk); };
    for (const t of w.progress?.perkTrees ?? []) walk(t.root);
    const near = Object.values(w.entities).filter(e => (e.type === 'npc' || e.type === 'player') && e.pos && far(e) < 40).sort((a, b) => far(a) - far(b));
    for (const x of [...near.map(e => ({ e, id: e.npcTemplate?.id ?? e.id, type: 'portrait' })), ...perks]) {
      if (seen.has(x.id)) continue;
      const blob = await window.__artRead(x.id, x.type);
      if (!blob?.size) continue; // the game is still making it, and asks here by itself
      const img = await createImageBitmap(blob).catch(() => null);
      if (img?.width === 256 && img.height === 256) return { ...x, blob };
      seen.add(x.id);
    }
    return null;
  }
  async function redoOne() {
    redoing = true;
    try {
      const x = await nextOld();
      if (!x || !await online() || (await (await bridge('/waiting')).json()).waiting || !turn({ now: true })) return;
      seen.add(x.id); // one try each time the game starts
      await store.storeMkdir('forge-art/before'); // the old one is kept, in case the player picked it
      await store.storeWrite(`forge-art/before/${x.type}-${String(x.id).replace(/[^\w-]/g, '_')}.webp`, await x.blob.arrayBuffer());
      await new Promise(ok => { const late = setTimeout(ok, 180000); redo.set(x.id, () => { clearTimeout(late); ok(); }); (x.type === 'perk' ? window.__artPerk : window.__artFace)(x.e, { force: true }); });
    } finally { redoing = false; }
  }

  const file = (id, type) => (type === 'sprite' || type === 'item' && opt.items) && opt.props !== 'Original' ? ids[id]?.[opt.props] : undefined;
  const changed = async (id, type) => { // a picture the game is still loading would come in afterwards and stay, so that one goes first
    await window.__vivScene?.spriteTexPromises?.get(id);
    setTimeout(() => window.__artChanged?.(`${id}/${type}`));
  };
  const picBlob = (f, d) => d instanceof Blob ? d : new Blob([d], { type: f.endsWith('.webp') ? 'image/webp' : 'image/png' });
  window.__propKey = (id, type) => { const f = file(id, type); return f && `-${f.slice(0, 8)}`; };
  window.__propArt = (id, type) => {
    const f = file(id, type);
    if (!f && type === 'item' && held.has(id)) wanted.add(id);
    return f && store.storeRead(DIR + f).then(d => {
      if (d) return picBlob(f, d);
      for (const list of [made, packs]) for (const k in list) if (list[k] === f) delete list[k];
      delete ids[id][opt.props]; // the file is gone: back to the game's picture
      save();
      setTimeout(changed, 500, id, type);
      return null;
    });
  };

  // Floors, water and walls: files the installer put in forge-floors/. Read when the game starts.
  const FLOORS = new Set(('asphalt-12 organic-02 organic-12 carpet-01 carpet-05 carpet-08 carpet-11 cobblestone-01 cobblestone-02 concrete-09 concrete-26 crystal-06 crystal-07 crystal-13 crystal-16 '
    + 'crystal-17 crystal-20 dirt-05 dirt-17 flagstone-08 flagstone-14 floorboards-01 floorboards-02 grass-02 grass-06 gravel-03 gravel-04 metal_deck-13 metal_deck-14 mud-08 mud-10 parquet-02 parquet-03 '
    + 'rock-01 rock-04 sand-01 sand-07 snow-07 snow-08 tech_panel-06 tech_panel-07 ceramic_tile-12 ceramic_tile-17 stone_tile-20 stone_tile-24 undergrowth-15 undergrowth-18 molten-02 water-04 water-06').split(' '));
  const painted = opt.floors === 'Painted';
  window.__artUrl = (url, named) => {
    if (named && /^blob:.*#/.test(url)) return url.split('#')[1]; // a drawn sprite: the same name every time, or the game bakes and keeps it again at every start
    const name = painted && /\/([a-z_]+-\d\d)-[\w-]+\.webp$/.exec(url)?.[1];
    return name && FLOORS.has(name) ? new URL(`forge-floors/${name}.webp`, document.baseURI).href : undefined;
  };
  // Walls are asked for by name, like wall-raised28-stone-rh_0: a piece of stone wall.
  window.__artWall = key => {
    const piece = painted && /^wall-raised28-((?:stone|wood|brick|steel)-(?:rh_[012]|rv_[012]|rpost))$/.exec(key)?.[1];
    return piece ? new URL(`forge-floors/wall-${piece}.webp`, document.baseURI).href : undefined;
  };
  const glow = () => { window.__noOutline = opt.noGlow; };
  glow();

  const look = t => t.physicalDescription || t.description || '';
  const isItem = t => !('size' in t);
  const kindOf = t => isItem(t) ? 'item' : 'sprite';
  const R = window.__rooms, OLD = t => [opt.props, t.name, look(t), isItem(t) ? 'item' : t.size].join('|'); // drawn before things were seen from the front
  const keyOf = t => [opt.props, t.name, look(t), isItem(t) ? 'icon' : `${R.sizeOf(t)} front`].join('|');
  const looseKey = key => { const p = key.split('|'); return [p[0], p[1].toLowerCase(), p.at(-1)].join('|'); };
  const ready = t => { const k = keyOf(t); return made[k] ?? packs[looseKey(k)] ?? packs[looseKey(OLD(t))]; };
  // Until its own picture is there, a thing borrows one: an old oak table looks like any other table of that size.
  const borrowed = new Set(), mark = t => `${t.id}|${opt.props}`;
  const noun = name => name.toLowerCase().trim().split(/[\s-]+/).at(-1).replace(/s$/, '');
  const similar = t => Object.entries({ ...packs, ...made }).find(([k]) => { const p = k.split('|'); return p[0] === opt.props && p.at(-1) === keyOf(t).split('|').at(-1) && noun(p[1]) === noun(t.name); })?.[1];
  const todoNow = all => all.filter(t => !ids[t.id]?.[opt.props] || borrowed.has(mark(t)) || !ready(t) || made[keyOf(t)] && made[keyOf(t)] !== ids[t.id][opt.props]); // the last: an older drawing, used until the new one is there
  function things() { // every kind of thing in this world, the nearest first
    const w = world(), seen = new Map();
    if (!w) return [];
    const all = Object.values(w.entities), me = (w.player ?? all.find(e => e.type === 'player'))?.pos ?? [0, 0];
    for (const e of all) {
      const t = e.objectTemplate;
      if (!t || !e.pos || t.sheet || t.door || !t.name) continue;
      const d = Math.hypot(e.pos[0] - me[0], e.pos[1] - me[1]);
      if (!(seen.get(t.id)?.d <= d)) seen.set(t.id, { t, d });
    }
    return [...items(w), ...[...seen.values()].sort((a, b) => a.d - b.d).map(x => x.t)];
  }
  const met = new Set(); // names of items seen in any window: shops, chests, loot
  function items(w) {
    if (!opt.items || !w.player) return [];
    const list = new Map(), add = t => t?.id && t.name && list.set(t.id, t);
    for (const i of [...(w.player.inventory ?? []), ...Object.values(w.player.equipment ?? {})]) add(i?.template);
    for (const img of document.querySelectorAll('.item-icon img[alt]')) if (img.alt) met.add(img.alt);
    for (const t of w.itemTemplates ?? []) if (met.has(t.name) || wanted.has(t.id)) add(t);
    return [...list.values()];
  }

  const failed = new Set();
  let busy = null, rest = 0, faceRest = 0;
  function use(t, f) {
    (ids[t.id] ??= {})[opt.props] = f;
    borrowed.delete(mark(t));
    held.delete(t.id);
    save();
    changed(t.id, kindOf(t));
  }
  async function draw(t, byHand, words = '') {
    if (busy) return byHand && toast('Still drawing the last one');
    const key = keyOf(t), style = opt.props;
    busy = t.name;
    refresh();
    try {
      const res = await bridge('/prop', {
        words, name: t.name, look: look(t) + (t.forSleep ? ', with a pillow and a blanket on it' : ''), style,
        ...isItem(t) ? { item: true } : { shape: R.kindOf(t), size: R.sizeOf(t), tall: t.heightM ?? 1 },
      });
      if (!res.ok) throw new Error((await res.json()).error);
      const f = `${crypto.randomUUID()}.png`;
      await store.storeWrite(DIR + f, await res.arrayBuffer());
      made[key] = f;
      if (opt.props === style) use(t, f); else save();
      if (byHand) toast(`${t.name} has a new look`);
    } catch (err) {
      const off = await down();
      if (off) rest = Date.now() + 30000; else failed.add(key);
      if (byHand) toast(off ? OFFLINE : `${t.name}: ${err.message}`);
      else console.info('[art]', t.name, err.message);
    }
    busy = null;
    refresh();
  }
  setInterval(() => {
    if (opt.props === 'Original' || !world() || !window.__artChanged) return world() && pill();
    const todo = todoNow(things());
    for (const t of todo) {
      if (ready(t)) { use(t, ready(t)); continue; }
      const like = !ids[t.id]?.[opt.props] && (made[OLD(t)] ?? (held.has(t.id) && similar(t))); // its picture from an older version, or one like it
      if (like) { use(t, like); borrowed.add(mark(t)); }
    }
    pill();
    if (busy || !opt.propsAuto || Date.now() < rest) return;
    const open = todoNow(todo).filter(t => !failed.has(keyOf(t)));
    const next = open.find(t => held.has(t.id)) ?? open[0]; // what can't be seen at all comes first
    if (redoing) return;
    if (Date.now() > faceRest) { // portraits have their own turn, or a big new area would keep them waiting for an hour
      faceRest = Date.now() + (opt.speed === 'As fast as possible' ? 2000 : 25000);
      redoOne().catch(err => console.info('[art] portrait', err.message));
      return;
    }
    if (!next || window.__peopleWaiting && !held.has(next.id)) return;
    if (turn({ fast: opt.speed === 'As fast as possible', now: held.has(next.id) })) draw(next);
  }, 1500);

  // How far along it is, in the corner, with a pause button.
  const pillBox = el('div', { id: 'fa-pill', hidden: true });
  function pill() {
    const all = opt.props === 'Original' ? [] : things(), left = todoNow(all).filter(t => !failed.has(keyOf(t))), going = opt.propsAuto || busy, place = making();
    pillBox.className = opt.progress === 'Small' ? 'small' : '';
    pillBox.hidden = opt.progress === 'Off' || !left.length && !place || !document.querySelector('.game-root');
    if (pillBox.hidden) return;
    const text = place ? `The game is making ${place.name}. People show up when it's ready` : !going ? 'New art is paused' : Date.now() < rest ? 'New art waits for Forge' : busy ? `Drawing ${all.length - left.length + 1} of ${all.length}: ${busy}` : `${all.length - left.length} of ${all.length} things have new art`;
    if (pillBox.dataset.text === text) return;
    pillBox.dataset.text = text;
    const button = (icon, name, onclick) => el('button', { className: 'small', textContent: icon, ariaLabel: name, title: name, onclick });
    pillBox.replaceChildren(el('b', { textContent: place ? '🏗️' : going ? `🎨 ${all.length - left.length}/${all.length}` : '⏸' }), el('span', { textContent: text }), place && !left.length ? '' :
      button(opt.propsAuto ? '⏸' : '▶', opt.propsAuto ? 'Pause' : 'Go on', () => { opt.propsAuto = !opt.propsAuto; pillBox.dataset.text = ''; pill(); refresh(); }),
      button('✕', 'Hide this. Turn it on again with F7, Art', () => { opt.progress = 'Off'; pill(); refresh(); }));
  }
  document.body.append(pillBox);

  // Sharing: every drawing in one file, smaller than the originals.
  const STYLES = ['Anime', 'Painted', '3D', 'Pixel art'];
  const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
  async function small(blob) {
    const img = await createImageBitmap(blob), c = el('canvas', { width: img.width, height: img.height });
    c.getContext('2d').drawImage(img, 0, 0);
    return new Promise(ok => c.toBlob(ok, 'image/webp', .88));
  }
  async function pack() {
    const art = [];
    for (const [key, f] of Object.entries({ ...packs, ...made })) {
      const d = await store.storeRead(DIR + f).catch(() => null);
      if (d) art.push({ key, data: await b64(await small(picBlob(f, d))) });
    }
    return { kind: 'anywhere-rpg-art', art };
  }
  async function saveAll() {
    const all = await pack();
    if (!all.art.length) return toast('Nothing is drawn yet');
    const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(all)], { type: 'application/json' })), download: 'Anywhere RPG art.json' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  async function loadAll(text) {
    let added = 0, had = 0;
    try {
      const all = JSON.parse(text);
      if (all.kind !== 'anywhere-rpg-art' || !Array.isArray(all.art)) throw 0;
      for (const { key, data } of all.art.filter(Boolean)) { // from someone else's PC, so each one is checked
        const parts = String(key).split('|');
        if (parts.length < 3 || !STYLES.includes(parts[0]) || key.length > 4000 || typeof data !== 'string' || data.length > 6e6) continue;
        if (made[key] || parts.length === 3 && packs[key]) { had++; continue; }
        try {
          const blob = await small(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))])); // drawn again here: only a picture gets through
          const f = `${crypto.randomUUID()}.webp`;
          await store.storeWrite(DIR + f, await blob.arrayBuffer());
          if (parts.length > 3) made[key] = f;
          packs[looseKey(key)] ??= f;
          added++;
        } catch { /* not a picture */ }
      }
    } catch { return toast("That isn't an art file from this mod"); }
    save();
    toast(added ? `${added} drawings added${had ? `, ${had} you already had` : ''}` : had ? 'You already have all of these' : 'No drawings in that file');
    refresh(true);
  }
  const chooser = el('input', { type: 'file', accept: '.json', hidden: true, onchange: async () => { const f = chooser.files[0]; if (f) await loadAll(await f.text()); chooser.value = ''; } });

  // A row for each thing nearby, with its picture.
  const pictures = {};
  function picture(f) {
    const img = el('img', { alt: '' });
    if (f) (pictures[f] ??= store.storeRead(DIR + f).then(d => d && URL.createObjectURL(picBlob(f, d)))).then(u => { if (u) img.src = u; });
    return img;
  }
  const restyle = () => { failed.clear(); for (const t of things()) changed(t.id, kindOf(t)); refresh(true); };
  window.__art = { restyle, pack, loadAll };
  let asking = null; // the thing whose "draw again" box is open
  tab('Art', () => {
    const all = things(), left = todoNow(all), done = all.filter(t => !left.includes(t)), on = opt.props !== 'Original';
    return [
      pick(opt, 'props', 'Things', [...STYLES, 'Original'], restyle),
      check(window.__light.opt, 'relief', 'Light follows the real shape of things and people', () => toast('The light changes the next time you start the game')),
      pick(opt, 'floors', 'Floors, walls', ['Painted', 'Original'], () => toast('Floors and walls change the next time you start the game')),
      check(opt, 'noGlow', 'No glowing edges around things', glow),
      ...R.ui(),
      el('h3', { textContent: 'Drawing' }),
      on ? check(opt, 'propsAuto', 'Keep drawing the rest as I play', refresh) : null,
      on ? pick(opt, 'speed', 'Speed', ['Easy on my PC', 'As fast as possible']) : null,
      on ? el('p', { className: 'mm-dim', textContent: 'Easy: three things right away in a new area, then one every 40 seconds. Things without any picture yet never wait.' }) : null,
      on ? el('label', { className: 'mm-check' }, el('input', { type: 'checkbox', checked: faces(), onchange: e => { opt.portraits = e.target.checked; } }), "Draw everyone's portraits and my perk icons too") : null,
      on ? check(opt, 'items', 'Redraw the items in my bag too', () => { for (const t of world()?.itemTemplates ?? []) if (ids[t.id]) changed(t.id, 'item'); refresh(true); }) : null,
      on ? pick(opt, 'progress', 'Progress', ['Small', 'Full', 'Off'], () => { pillBox.dataset.text = ''; pill(); }) : null,
      on ? el('p', { className: 'mm-dim', textContent: 'Small: a little counter in the corner. Point at it to see more and to pause.' }) : null,
      on ? el('p', { className: 'mm-dim', textContent: `${done.length} of ${all.length} kinds of things are done.${busy ? ` Drawing: ${busy}…` : ''}` }) : null,
      on && all.length ? el('h3', { textContent: 'Near you' }) : null,
      ...(on ? all.slice(0, 14) : []).map(t => el('div', { className: 'mm-prop' }, picture(ids[t.id]?.[opt.props]), el('span', { textContent: t.name }),
        el('button', { className: 'small', textContent: ids[t.id]?.[opt.props] ? 'Draw again' : 'Draw', disabled: !!busy, onclick: () => {
          if (!ids[t.id]?.[opt.props]) return draw(t, true);
          asking = asking === t.id ? null : t.id;
          refresh(true);
          document.querySelector('.mm-ask input')?.focus();
        } }),
        asking !== t.id ? null : el('form', { className: 'mm-ask', onsubmit: e => { e.preventDefault(); const box = e.target.querySelector('input'); asking = null; box.blur(); draw(t, true, box.value.trim()); } },
          el('input', { placeholder: 'Like: make it a round table', maxLength: 200, ariaLabel: 'What should it look like?' }), el('button', { className: 'small primary', textContent: 'Draw' })))),
      on ? el('h3', { textContent: 'Share your art' }) : null,
      on ? el('p', { className: 'mm-dim', textContent: "Put all your drawings in one file, or load a friend's file so you don't have to draw them." }) : null,
      on ? el('div', { className: 'mm-row' }, el('button', { textContent: 'Save to a file', onclick: saveAll }), el('button', { textContent: 'Load a file', onclick: () => chooser.click() }), chooser) : null,
    ].filter(Boolean);
  });
  document.head.append(el('style', { textContent: '.mm-prop{display:grid;grid-template-columns:48px 1fr auto;gap:10px;align-items:center;margin:6px 0}.mm-prop img{width:48px;height:48px;object-fit:contain}.mm-prop img:not([src]){visibility:hidden}.mm-ask{grid-column:1/-1;display:flex;gap:6px}.mm-ask input{flex:1}'
    + '#fa-pill{position:fixed;right:14px;bottom:58px;z-index:30;display:flex;align-items:center;gap:8px;padding:5px 6px 5px 14px;border-radius:999px;font:13px var(--ui-font);color:var(--text);background:color-mix(in srgb,var(--panel) 88%,transparent);border:1px solid var(--border)}'
    + '#fa-pill.small{padding:3px 10px;gap:0;opacity:.7}#fa-pill.small:hover{padding:5px 6px 5px 14px;gap:8px;opacity:1}#fa-pill.small:not(:hover)>:not(b),#fa-pill.small:hover>b,#fa-pill:not(.small)>b{display:none}#fa-pill b{font-weight:500}'
    + '#fa-pill[hidden],body.mm-clean #fa-pill{display:none}#fa-pill button{border-radius:999px;min-width:26px;padding:2px 6px}#fa-pill span{max-width:400px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' }));
})();
