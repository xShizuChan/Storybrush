// Save points, the time loop, and a load screen sorted by story.
// A save holds the whole world, so going back to one undoes everything exactly, without any AI.
(() => {
  // ---- The world as it was, with the places found since then (pure, tested in test_mod.mjs) ----
  // Things far away are kept in their place's own box (site or land tile), so everything is looked up through all boxes.
  const boxes = s => [s, ...(s.unbounded?.sites ?? []).flatMap(x => [x.content, x.waiting && { entities: x.waiting, regions: [] }]), ...Object.values(s.unbounded?.tiles ?? {}).map(t => t.content)].filter(Boolean);
  const all = (s, kind) => boxes(s).flatMap(b => b[kind] ?? []);
  const mid = e => e.pos ? [e.pos[0] + e.size[0] / 2, e.pos[1] + e.size[1] / 2] : [e.position[0] + e.size[0] / 2, e.position[1] + e.size[1] / 2];
  const within = (p, r) => p[0] >= r.position[0] && p[1] >= r.position[1] && p[0] < r.position[0] + r.size[0] && p[1] < r.position[1] + r.size[1];
  const TILE = 32, INSIDE = 4e6, tileOf = p => p.map(v => Math.floor(v / TILE)); // floors of buildings lie far off, from 4194304 on
  const built = s => (s.unbounded?.sites ?? []).filter(x => x.state === 'realized').map(x => x.id);
  const LATE = ['animationId', 'stockSprite', 'stockColor', 'spriteColor', 'gender', 'description', 'physicalDescription', 'voiceProfile', 'voiceIds', 'level', 'schedule', 'speaks', 'merchant', 'groundTexture', 'ambience', 'startingEffects']; // what the AI fills in a little later
  const late = (old, now) => { for (const k of LATE) if (old[k] === undefined && now[k] !== undefined) old[k] = now[k]; if (old.merchant && !old.merchant.stock && now.merchant?.stock) old.merchant = now.merchant; };
  const FRESH = ['memory', 'mindset', 'speech', 'actionQueue', 'queueAnchor', 'nextActionAt', 'walk', 'approach', 'attachment', 'activity', 'sentTo', 'dead', 'awaitingOverseerSince', 'overseerPasses', 'walkLoggedSeq', 'gateLoggedSeq'];

  /** old: the save to go back to. now: the world as it is. Gives old, plus the places that are only in now. null: now comes from another branch of the story. */
  function withPlaces(old, now) {
    const has = { regions: new Map(all(old, 'regions').map(r => [r.id, r])), entities: new Map(all(old, 'entities').map(e => [e.id, e])) };
    const here = { regions: all(now, 'regions'), entities: all(now, 'entities') }, ids = new Set(here.regions.map(r => r.id)), sites = new Set(built(now));
    if (built(old).some(id => !sites.has(id)) || [...has.regions.keys()].some(id => !ids.has(id))) return null;
    const out = structuredClone(old), u = out.unbounded, n = now.unbounded && structuredClone(now.unbounded), known = new Set(built(old)), owners = n?.owners ?? {};
    const mine = { regions: new Map(all(out, 'regions').map(r => [r.id, r])), entities: new Map(all(out, 'entities').map(e => [e.id, e])) };
    for (const kind of ['regions', 'entities']) for (const x of here[kind]) if (mine[kind].has(x.id)) { late(mine[kind].get(x.id), x); if (x.lockName && x.formerNames) Object.assign(mine[kind].get(x.id), { name: x.name, formerNames: [...x.formerNames], lockName: true }); } // the name you gave them stays
    for (const kind of ['itemTemplates', 'objectTemplates', 'npcTemplates']) {
      const by = new Map((out[kind] ??= []).map(t => [t.id, t]));
      for (const t of now[kind] ?? []) if (by.has(t.id)) late(by.get(t.id), t); else out[kind].push(structuredClone(t));
    }
    const newSite = e => owners[e.id] && sites.has(owners[e.id]) && !known.has(owners[e.id]);
    const rooms = here.regions.filter(r => !has.regions.has(r.id)), names = new Set(rooms.map(r => r.name)), inNew = e => rooms.some(r => within(mid(e), r));
    const newLand = e => { const t = u?.tiles?.[tileOf(mid(e)).join()]; return !!u && mid(e)[0] < INSIDE && !t?.seen && !t?.sceneryPlaced && !owners[e.id]; };
    const people = e => newSite(e) || e.schedule?.some(s => names.has(s.location)) || typeof e.npcHome === 'string' && rooms.some(r => r.id === e.npcHome || r.name === e.npcHome);
    let things = here.entities.filter(e => !has.entities.has(e.id) && e.type !== 'player' && (e.type === 'npc' ? people(e) || newLand(e) : newSite(e) || e.scenery || inNew(e) || newLand(e)));
    // Stairs and gates come in twos: the end in an old room belongs to the new floor it leads to
    const kept = new Set([...has.entities.keys(), ...things.map(e => e.id)]), leads = e => e.portal?.to && kept.has(e.portal.to);
    things = [...things, ...here.entities.filter(e => e.type === 'object' && !kept.has(e.id) && leads(e))];
    for (const e of here.entities) { const was = mine.entities.get(e.id); if (was && !was.portal && leads(e)) was.portal = structuredClone(e.portal); }
    const fresh = things.map(e => { const c = structuredClone(e); for (const k of FRESH) delete c[k]; c.hp = c.maxHp; c.statusEffects = []; c.moving = false; return c; });
    // What stood where a new building is now had to make room for it
    const left = new Set(here.entities.map(e => e.id)), cleared = e => !left.has(e.id) && e.type === 'object' && inNew(e);
    for (const b of boxes(out)) b.entities = b.entities.filter(e => !cleared(e));
    if (!n) { out.regions.push(...structuredClone(rooms)); out.entities.push(...fresh); return out; }
    const site = new Map(u.sites.map(x => [x.id, x])), me = out.entities.find(e => e.id === out.playerId);
    for (const x of n.sites) {
      const o = site.get(x.id);
      delete x.content; delete x.waiting;
      if (o?.content) x.content = o.content;
      if (o?.waiting) x.waiting = o.waiting;
      if (!known.has(x.id)) delete x.visited; else if (o && !o.visited) delete x.visited;
    }
    for (const [k, t] of Object.entries(n.tiles)) { delete t.content; if (u.tiles[k]?.content) t.content = u.tiles[k].content; }
    const floors = here.regions.filter(r => r.pocket);
    const put = (x, kind) => { // into the box of its place; the game takes out what is near you
      const floor = floors.find(r => within(mid(x), r)), home = n.sites.find(s => s.id === owners[(floor ?? x).id]);
      if (floor && !home) return void out[kind].push(x); // the game keeps these at hand too
      const box = home ?? (n.tiles[tileOf(mid(x)).join()] ??= {});
      (box.content ??= { regions: [], entities: [] })[kind].push(x);
    };
    for (const r of rooms) put(structuredClone(r), 'regions');
    for (const e of fresh) put(e, 'entities');
    out.unbounded = n;
    n.anchor = u.anchor;
    // One tile of land around you: the game then works out for itself what else is close
    if (me) { const t = tileOf(mid(me)[0] > INSIDE ? u.anchor : mid(me)); n.live = { position: [t[0] * TILE, t[1] * TILE], size: [TILE, TILE] }; }
    return out;
  }

  const KEEP = { Nothing: 0, 'Memories': 1, 'Memories, level and skills': 2, 'Memories, level, skills and items': 3 };
  const dayOf = t => Math.floor(t / 86400) + 1, hour = t => `${String(Math.floor(t % 86400 / 3600)).padStart(2, '0')}:${String(Math.floor(t % 3600 / 60)).padStart(2, '0')}`;
  const tail = (s, n) => s.length <= n ? s : `…${s.slice(s.length - n).replace(/^\S*\s/, '')}`;
  /** The save that starts the next loop. from: the save to go back to, now: how it ended, keep: what you take with you, n: the number of the loop that starts. */
  function nextLoop(from, now, keep, n, why = '') {
    const out = structuredClone(from), level = KEEP[keep] ?? 1, me = out.entities.find(e => e.id === out.playerId), was = all(now, 'entities').find(e => e.id === now.playerId);
    // Your own choices and the pictures of effects aren't part of the loop. The dice go on, or every loop would roll the same.
    for (const k of ['hotbar', 'macros', 'imageSettings', 'narrativeRules', 'narrativeFlavor', 'worldBackground', 'difficulty', 'xpMultiplier', 'language', 'vfxPicks', 'rngCounter']) if (now[k] !== undefined) out[k] = structuredClone(now[k]);
    out.notes = (out.notes ?? []).filter(x => x.label !== 'Time loop');
    if (level >= 1) {
      out.notes.push({ label: 'Time loop', pinned: true, text: `Time went back to day ${dayOf(out.gameTimeSecs)}, ${hour(out.gameTimeSecs)}. This is loop ${n}. Only ${me.name} remembers the earlier loops. For everyone else none of it has happened, and those who died are alive.` });
      let sum = now.memorySummary ?? '';
      if (out.memorySummary && sum.startsWith(out.memorySummary)) sum = sum.slice(out.memorySummary.length); // what the AI knows anyway
      sum = sum.replace(/What only .{1,80}? remembers, from earlier loops: /g, '').trim();
      const past = [sum && tail(sum, 700), `Loop ${n - 1} ended on day ${dayOf(now.gameTimeSecs)}${why ? `: ${why}` : ''}.`].filter(Boolean).join(' ');
      out.memorySummary = `${out.memorySummary ? `${out.memorySummary}\n` : ''}What only ${me.name} remembers, from earlier loops: ${past}`;
    }
    if (level >= 2 && now.progress) {
      out.progress = structuredClone(now.progress);
      if (level < 3) { const own = JSON.stringify(out.progress.perkTrees ?? []); out.progress.equippedPassives = (out.progress.equippedPassives ?? []).filter(id => own.includes(`"${id}"`)); } // not what a left-behind item gave you
      if (out.progress.perkCooldowns) out.progress.perkCooldowns = Array.isArray(out.progress.perkCooldowns) ? [] : {};
      me.maxHp = was.maxHp; me.hp = was.maxHp;
      if (was.level !== undefined) me.level = was.level;
    }
    if (level >= 2) { const { cls, noClass, geared } = now.sb ?? {}; out.sb = { ...out.sb, cls, noClass, ...level >= 3 && { geared } }; } // your class goes with your skills
    else if (out.hotbar) { const own = JSON.stringify([out.progress?.perkTrees, out.itemTemplates]); out.hotbar = out.hotbar.map(h => h?.perkId && !own.includes(`"${h.perkId}"`) ? null : h); }
    const need = new Map((now.itemTemplates ?? []).map(t => [t.id, t])), got = new Set(out.itemTemplates.map(t => t.id));
    if (level >= 3) for (const k of ['inventory', 'equipment', 'money']) if (was[k] !== undefined) me[k] = structuredClone(was[k]); else delete me[k];
    if (level >= 3) for (const i of [...(me.inventory ?? []), ...Object.values(me.equipment ?? {})]) if (i && !got.has(i.templateId) && need.has(i.templateId)) { got.add(i.templateId); out.itemTemplates.push(structuredClone(need.get(i.templateId))); }
    if (level >= 3) for (const i of [...(me.inventory ?? []), ...Object.values(me.equipment ?? {})]) delete i?.stolenAtSecs;
    out.logCounter = (out.logCounter ?? 0) + 1;
    (out.log ??= []).push({ id: out.logCounter, t: out.gameTimeSecs, type: 'story', text: level ? `You open your eyes, and it's day ${dayOf(out.gameTimeSecs)} again. Only you remember.` : `Day ${dayOf(out.gameTimeSecs)} begins.` });
    return out;
  }
  window.__loop = { withPlaces, nextLoop, all, KEEP };
  if (!window.__modMenu?.sheet) return; // the test only needs what's above

  const S = window.__sceneImages, { el, check, pick, options, refresh, tab, sheet } = window.__modMenu, { toast } = S, store = window.vivarium;
  const opt = options({ sleepPoints: true, groupSaves: true });
  const read = async path => { const data = await store.storeRead(path).catch(() => null); return data ? new TextDecoder().decode(data) : null; };
  const write = (path, text) => store.storeWrite(path, text);
  const json = async path => { try { return JSON.parse(await read(path)); } catch { return null; } }; // null: missing, or cut off when the PC went down
  const world = () => window.__play?.world?.player && document.querySelector('.game-root') ? window.__play.world : null;
  const file = (id, name) => `saves/${id}/${name}.storybrush`; // the game only lists .json files as saves
  const ready = () => !!(window.__pack && window.__loadSave);
  const label = w => [`Day ${dayOf(w.gameTimeSecs)}, ${hour(w.gameTimeSecs)}`, window.__map.where(w)].filter(Boolean).join(' · ');

  // ---- What we know about each save, read once ----
  const seen = new Map(); // "world/slot|time" -> its line
  async function info(m) {
    const key = `${m.worldId}/${m.slot}|${m.savedAt}`;
    if (!seen.has(key)) seen.set(key, (async () => {
      const s = JSON.parse(await read(`saves/${m.worldId}/${m.slot}.json`)), p = s.entities.find(e => e.id === s.playerId) ?? s.entities.find(e => e.type === 'player'), w = { ...s, player: p }, q = window.__map.quest(w);
      const { inventory, equipment, ...me } = p, small = { scenarioName: s.scenarioName, rngSeed: s.rngSeed, gameTimeSecs: s.gameTimeSecs, player: { ...me, inventory: [] } };
      return { ...m, when: new Date(m.savedAt).toLocaleString(document.documentElement.lang || undefined), seed: s.rngSeed, dead: !!p.dead, who: p.name, line: [p.name, `level ${s.progress?.level ?? 1}`, window.__map.where(w), q && `★ ${q.text}`].filter(Boolean).join(' · '), pic: () => savePic(small, m.savedAt, m.worldId) };
    })());
    return seen.get(key);
  }
  async function metas(id) { // newest first
    const out = [];
    for (const world of id ? [id] : await store.storeList('saves')) for (const f of await store.storeList(`saves/${world}`)) if (f.endsWith('.meta.json')) try { out.push(JSON.parse(await read(`saves/${world}/${f}`))); } catch { }
    return out.filter(m => m?.slot).sort((a, b) => b.savedAt - a.savedAt);
  }
  window.__saves = async () => (await Promise.all((await metas()).map(m => info(m).catch(e => { console.warn('[saves]', m.slot, e); return null; })))).filter(Boolean);
  const stampOf = ms => { const d = new Date(ms), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; }; // scene pictures are named after the time they were drawn
  async function savePic(w, savedAt, id) { // the last scene before that save, or a painting of that day, or your face, or anything from this story
    const url = await S.picture(w, s => s.kind !== 'end' && s.id.slice(0, 15) <= stampOf(savedAt));
    if (url) return url;
    const key = `forge-mem|${w.scenarioName}|${w.player.id}|${w.player.name}`, day = dayOf(w.gameTimeSecs), album = JSON.parse(localStorage.getItem(`${key}|${w.rngSeed}`) ?? localStorage.getItem(key) ?? '{}').album ?? [];
    for (const a of album.filter(a => a.day <= day).slice(-3).reverse()) {
      const data = await store.storeRead(`forge-art/${a.file}.webp`).catch(() => null);
      if (data) return URL.createObjectURL(new Blob([data], { type: 'image/webp' }));
    }
    const face = await store.storeRead(`saves/${id}/media/${w.player.id}/${w.player.id}-portrait.webp`).catch(() => null);
    return face?.byteLength ? URL.createObjectURL(new Blob([face], { type: 'image/webp' })) : S.picture(w, s => s.kind !== 'end');
  }

  // ---- This story: its loop and its save points ----
  const NEW = { on: false, n: 1, keep: 'Memories', places: true, days: 0, auto: false, asked: false, start: null };
  let story = null; // { id, w, loop, list, mark }
  let busy = false;
  async function open(w) {
    const id = window.__play.worldId;
    const s = story = { id, w, loop: { ...NEW, ...(await json(file(id, 'loop')) ?? await json(file(id, 'loop-copy'))) }, list: [], mark: null, asleep: !!w.player.activity?.asleep };
    if (!s.loop.start && (w.activeRealSecs ?? 1e9) < 300 && w.gameTimeSecs - (w.log?.[0]?.t ?? 0) < 1800 && !await store.storeSize(file(id, 'story-start')).catch(() => 1)) await write(file(id, 'story-start'), window.__pack(w)); // so a loop can start at the very beginning, even if you only think of it later
    s.beginning = await store.storeSize(file(id, 'story-start')).catch(() => 0) > 0;
    await relist();
  }
  async function relist() { const s = story; s.list = await metas(s.id); if (s === story) refresh(); }
  const keepLoop = async (s = story) => { for (const f of ['loop', 'loop-copy']) await write(file(s.id, f), JSON.stringify(s.loop)); }; // one of them is always whole
  const startOf = async (id, places) => { const s = places && await json(file(id, 'loop-map')) || await json(file(id, 'loop-start')); if (!s) throw new Error('the start of the loop is missing. Pick a new one in F7 > Tools > Saves'); return s; };
  const lines = w => boxes(w).reduce((n, b) => n + b.regions.length, 0);
  const signs = w => `${built(w).length}|${lines(w)}|${w.entities.filter(e => e.merchant?.stock).length}`; // a new place, a new building, or a shop that has its goods

  /** Adds the places found since then to the save the loop goes back to, while they are still as they were made. */
  async function learn(s, w) {
    const { loop, id } = s;
    if (!loop.on || !loop.start) return;
    const from = await startOf(id, true), more = withPlaces(from, JSON.parse(window.__pack(w)));
    if (more) await write(file(id, 'loop-map'), JSON.stringify(more));
  }
  async function startAt(text, name) { // text: a save, as text
    const s = JSON.parse(text);
    if (all(s, 'entities').find(e => e.id === s.playerId)?.dead) return toast("That save can't be the start: you are dead in it");
    await write(file(story.id, 'loop-start'), text);
    await store.storeDelete(file(story.id, 'loop-map')).catch(() => {});
    Object.assign(story.loop, { on: true, n: 1, start: { name, t: s.gameTimeSecs } });
    story.mark = null;
    await keepLoop();
    toast(`The loop starts at: ${name}`);
    refresh(true);
  }

  const saveTo = async (id, slot, name, s) => {
    await write(`saves/${id}/${slot}.json`, JSON.stringify(s));
    await write(`saves/${id}/${slot}.meta.json`, JSON.stringify({ worldId: id, slot, name, scenarioName: s.scenarioName, savedAt: Date.now(), gameTimeSecs: s.gameTimeSecs }));
  };
  async function load(id, slot) {
    const bad = await window.__loadSave(id, slot);
    if (bad) throw new Error(bad);
    for (let i = 0; i < 100 && !document.querySelector('.game-root'); i++) await new Promise(ok => setTimeout(ok, 50));
  }

  // ---- Going back ----
  function curtain(big, small) {
    const box = el('div', { className: 'fx fx-full fs-back' }, el('div', {}, el('i', { textContent: '⟲' }), el('b', { textContent: big }), el('span', { textContent: small })));
    document.body.append(box);
    return { box, off: () => { box.classList.add('out'); setTimeout(() => box.remove(), 700); } };
  }
  async function rewind(why = '') {
    const w = world(), s = story;
    if (busy || !w || s?.w !== w || !s.loop.start) return false;
    busy = true;
    let veil;
    try {
      if (!s.loop.asked && !await ask()) return false;
      const { loop, id } = s, started = Date.now();
      window.__play.setUiHold?.(true);
      veil = curtain(`Loop ${loop.n + 1}`, `Back to day ${dayOf(loop.start.t)}, ${hour(loop.start.t)}`);
      await new Promise(ok => setTimeout(ok, 700)); // dark first, so the work below isn't seen
      document.querySelectorAll('.fx-full:not(.fs-back)').forEach(n => n.remove()); // the gravestone
      await learn(s, w);
      const now = JSON.parse(window.__pack(w)), from = await startOf(id, loop.places);
      const next = nextLoop(from, now, loop.keep, loop.n + 1, why);
      await saveTo(id, 'manual-loop_end', `⟲ End of loop ${loop.n}: ${label(w)}`, now); // nothing is lost: this one can be loaded again
      await saveTo(id, 'manual-loop_now', `⟲ Start of loop ${loop.n + 1}`, next);
      loop.n++;
      await keepLoop(s);
      await new Promise(ok => setTimeout(ok, Math.max(0, 2200 - (Date.now() - started))));
      await load(id, 'manual-loop_now');
      toast(`Loop ${loop.n}. It's day ${dayOf(next.gameTimeSecs)}, ${hour(next.gameTimeSecs)} again.`);
      return true;
    } catch (e) {
      console.warn('[saves] rewind', e);
      window.__play?.setUiHold?.(false);
      toast(`Couldn't go back: ${e.message}`);
      return false;
    } finally { veil?.off(); busy = false; }
  }
  const choices = (loop, changed) => [
    el('label', { className: 'mm-pick' }, 'You keep', (() => { const s = el('select', { onchange: e => { loop.keep = e.target.value; changed(); } }, ...Object.keys(KEEP).map(k => el('option', { value: k, textContent: k }))); s.value = loop.keep; return s; })()),
    el('label', { className: 'mm-check' }, el('input', { type: 'checkbox', checked: loop.places, onchange: e => { loop.places = e.target.checked; changed(); } }), 'Places I found stay the same'),
    el('p', { className: 'mm-dim', textContent: 'Off: the AI makes them up again when you get there, so they can be different.' })];
  const ask = () => new Promise(done => { // the first time you go back
    let go = false;
    const { loop } = story, box = sheet('⟲ Back to the start', 'small-sheet',
      el('p', { textContent: `Everything goes back to day ${dayOf(loop.start.t)}, ${hour(loop.start.t)}: the time, the people, what they remember, quests and things. What comes with you?` }),
      ...choices(loop, () => {}),
      el('p', { className: 'mm-dim', textContent: 'You can change this any time in F7 > Tools > Saves. How this loop ended is saved too, so you can always return to it.' }),
      el('div', { className: 'mm-row' }, el('button', { className: 'primary', textContent: '⟲ Go back', onclick: () => { go = true; box.close(); } }), el('button', { textContent: 'Not now', onclick: () => box.close() })));
    box.box.addEventListener('close', async () => { if (go) { loop.asked = true; await keepLoop(); } done(go); });
  });

  // ---- Save points (their slots have a _, which the game's own save window never uses, so a save you named yourself is never taken for one) ----
  async function point(name, slot = `manual-point_${Date.now().toString(36)}`) {
    if (!world()) return toast('Load a game first');
    if (world().player.dead) return toast("You can't set a save point while you are dead");
    const v = window.__play;
    await v.save(slot, name);
    await relist();
  }
  async function slept(w) { // the five newest nights are enough
    await point(`🌙 ${label(w)}`, `manual-sleep_${Date.now().toString(36)}`);
    for (const m of story.list.filter(m => KIND(m) === 'sleep').slice(5)) await remove(m);
    toast('Saved while you sleep');
  }
  const remove = async m => { for (const e of ['json', 'meta.json']) await store.storeDelete(`saves/${m.worldId}/${m.slot}.${e}`); };

  let looking = false;
  setInterval(async () => {
    const w = world();
    if (!w || !ready() || looking || busy) return;
    looking = true;
    try {
      if (story?.w !== w) await open(w);
      const s = story, asleep = !!w.player.activity?.asleep;
      if (asleep && !s.asleep && opt.sleepPoints && !w.player.dead) await slept(w);
      s.asleep = asleep;
      if (!s.loop.on || !s.loop.start || w.player.dead) return;
      const mark = signs(w);
      if (s.mark !== mark) { await learn(s, w); s.mark = mark; }
      s.alive = true;
      const end = s.loop.days ? s.loop.start.t + s.loop.days * 86400 - w.gameTimeSecs : Infinity;
      if (end > 0) s.inside = true;
      if (end > 0 && end < 3600 && s.warned !== s.loop.n) { s.warned = s.loop.n; toast('The loop closes in less than an hour'); }
      if (end <= 0 && s.inside) { s.inside = false; looking = false; await rewind('time ran out'); } // once: not again after "Not now", and not when you return to how a loop ended
    } catch (e) { console.warn('[saves]', e); } finally { looking = false; }
  }, 3000);
  let asked = {};
  /** For the gravestone: is there a loop to go back to, and which one is this? undefined: this story was just loaded, ask again in a moment. */
  window.__loop.state = () => {
    const w = world();
    if (!w || !ready()) return null;
    if (asked.w !== w) asked = { w, at: Date.now() };
    if (story?.w !== w) return Date.now() - asked.at < 10000 ? undefined : null;
    return story.loop.on && story.loop.start ? { n: story.loop.n, auto: story.loop.auto && !!story.alive, day: dayOf(story.loop.start.t) } : null;
  };
  window.__loop.rewind = rewind;
  window.__loop.point = point;

  // ---- F7 > Tools > Saves ----
  const KIND = m => /^manual-(point|sleep|loop)_/.exec(m.slot)?.[1];
  const sure = (b, act) => { b.onclick = () => { if (b.dataset.sure) return act(); const was = b.textContent; b.dataset.sure = 1; b.textContent = 'Sure?'; setTimeout(() => { delete b.dataset.sure; b.textContent = was; }, 3000); }; return b; }; // a second click does it
  const begin = (b, act) => { if (story.loop.start) return sure(b, act); b.onclick = act; return b; }; // there is a loop already: a second click replaces its start
  function row(m, tools = true) {
    const img = el('img', { alt: '' }), line = el('small', { className: 'mm-dim', textContent: new Date(m.savedAt).toLocaleString() });
    info(m).then(i => { line.textContent = i.line; return i.pic(); }).then(u => { if (u) img.src = u; }, () => {});
    return el('div', { className: 'fs-point' }, img, el('div', {}, el('b', { textContent: m.name }), line, !tools ? null : el('div', { className: 'mm-row' },
      sure(el('button', { className: 'small', textContent: 'Load', title: 'Everything since your last save is lost' }), () => load(m.worldId, m.slot).catch(e => toast(`Couldn't load it: ${e.message}`))),
      begin(el('button', { className: 'small', textContent: '⟲ Loop from here' }), async () => startAt(await read(`saves/${m.worldId}/${m.slot}.json`), m.name)),
      sure(el('button', { className: 'small', textContent: 'Delete' }), async () => { await remove(m); await relist(); }))));
  }
  tab('Saves', () => {
    const w = world(), s = w && story?.w === w ? story : null, screen = check(opt, 'groupSaves', 'Sort the load screen by story');
    if (!ready()) return [el('p', { textContent: "This part doesn't work with your version of the game yet." })];
    if (!s) return [el('p', { className: 'mm-dim', textContent: 'Load or start a game first.' }), screen];
    const name = el('input', { type: 'text', value: `★ ${label(w)}`, ariaLabel: 'Name of the save point' }), { loop } = s, points = s.list.filter(m => ['point', 'sleep'].includes(KIND(m))), end = s.list.find(m => m.slot === 'manual-loop_end');
    const changed = () => keepLoop().then(() => refresh(true)), days = { 0: 'Never', 1: 'Every day', 2: 'Every 2 days', 3: 'Every 3 days', 7: 'Every week' };
    const every = el('select', { onchange: e => { loop.days = +e.target.value; changed(); } }, ...Object.entries(days).map(([value, textContent]) => el('option', { value, textContent })));
    every.value = loop.days;
    return [
      el('h3', { textContent: 'Save points' }),
      el('p', { className: 'mm-dim', textContent: 'As many as you like. The autosave never writes over them.' }),
      name, el('div', { className: 'mm-row' }, el('button', { textContent: '★ Set a save point', onclick: async () => { await point(name.value.trim() || label(w)); toast('Save point set'); } })),
      check(opt, 'sleepPoints', 'Also when I go to sleep (keeps the last 5 nights)'),
      ...points.slice(0, 30).map(m => row(m)),
      el('h3', { textContent: 'Time loop' }),
      el('p', { className: 'mm-dim', textContent: 'When you die, the day starts again. The world forgets everything, and you choose what you keep. Uses no AI.' }),
      ...(loop.start ? [
        el('label', { className: 'mm-check' }, el('input', { type: 'checkbox', checked: loop.on, onchange: e => { loop.on = e.target.checked; changed(); } }), 'The loop is on in this story'),
        el('p', { textContent: `Loop ${loop.n}. It starts at: ${loop.start.name}` }),
        ...choices(loop, changed),
        el('label', { className: 'mm-pick' }, 'Also go back', every),
        el('label', { className: 'mm-check' }, el('input', { type: 'checkbox', checked: loop.auto, onchange: e => { loop.auto = e.target.checked; changed(); } }), 'Go back at once when I die, without the gravestone'),
        el('div', { className: 'mm-row' }, loop.on ? sure(el('button', { textContent: '⟲ Go back now' }), () => { window.__modMenu.toggle(); rewind(); }) : null, end ? sure(el('button', { textContent: 'Return to the last loop', title: end.name }), () => load(end.worldId, end.slot).catch(e => toast(`Couldn't load it: ${e.message}`))) : null)] : []),
      el('p', { textContent: loop.start ? 'Start the loop somewhere else:' : 'Where should the loop start?' }),
      el('div', { className: 'mm-row' },
        s.beginning ? begin(el('button', { className: 'small', textContent: 'The beginning of this story' }), async () => startAt(await read(file(s.id, 'story-start')), 'the beginning of this story')) : null,
        begin(el('button', { className: 'small', textContent: 'Right now' }), () => startAt(window.__pack(w), label(w)))),
      el('p', { className: 'mm-dim', textContent: `${s.beginning ? 'Or' : 'This story began before the mod could remember its first day. Or'} click "Loop from here" on a save point above.` }),
      el('h3', { textContent: 'Load screen' }), screen,
    ];
  });

  // ---- The load screen, sorted by story; and "Continue" in the main menu ----
  const keyOf = r => { let f = r[Object.keys(r).find(k => k.startsWith('__reactFiber$'))]; return typeof f?.key === 'string' && f.key.includes('/') ? f.key.split('/') : null; }; // the game's own name for the row: world/slot
  const CHIP = { autosave: 'Autosave', quicksave: 'Quick save' }, CHIPS = { point: '★ Save point', sleep: '🌙 Sleep', loop: '⟲ Loop' };
  const openStories = new Set();
  let stories = null; // { list, first, count }
  function shelf(list, rows) { // puts a heading above each story's saves; the game's rows stay where they are, only their order on screen changes
    const box = rows[0].parentElement, groups = Map.groupBy(rows, r => keyOf(r)?.[0] ?? '');
    for (const h of box.querySelectorAll('.fs-story')) if (!groups.has(h.dataset.id)) h.remove();
    box.classList.toggle('fs-shelf', opt.groupSaves);
    if (!opt.groupSaves) { for (const h of box.querySelectorAll('.fs-story')) h.remove(); for (const r of rows) { r.style.order = ''; r.classList.remove('fs-shut'); } return; }
    const newest = id => list.find(m => m.worldId === id), order = [...groups.keys()].sort((a, b) => (newest(b)?.savedAt ?? 0) - (newest(a)?.savedAt ?? 0));
    if (stories && !stories.first) { stories.first = true; openStories.clear(); openStories.add(order[0]); }
    order.forEach((id, i) => {
      let h = box.querySelector(`.fs-story[data-id="${CSS.escape(id)}"]`);
      const m = newest(id), mine = groups.get(id), isOpen = openStories.has(id) || order.length === 1;
      if (!m) return;
      if (!h) {
        const img = el('span', { className: 'fs-pic', textContent: m.scenarioName[0] }), line = el('small', { className: 'muted' }), num = el('span', { className: 'fs-num' });
        h = el('div', { className: 'fs-story', onclick: () => { if (openStories.has(id)) openStories.delete(id); else openStories.add(id); shelf(list, [...box.querySelectorAll('.list-row')]); } }, img,
          el('div', {}, el('b', { textContent: m.scenarioName }), line), num,
          el('button', { className: 'primary', textContent: 'Continue', title: `Loads the newest save: ${m.name}`, onclick: e => { e.stopPropagation(); const to = [...box.querySelectorAll('.list-row')].find(r => keyOf(r)?.join('/') === `${m.worldId}/${m.slot}`); to?.querySelector('button.primary').click(); } }));
        h.dataset.id = id;
        info(m).then(s => { line.textContent = `${s.line} · day ${dayOf(m.gameTimeSecs)} · played ${new Date(m.savedAt).toLocaleDateString()}`; return s.pic(); }).then(u => { if (u) img.replaceChildren(el('img', { src: u, alt: '' })); }, () => {});
        box.append(h);
      }
      h.querySelector('.fs-num').textContent = `${isOpen ? '▾' : '▸'} ${mine.length} ${mine.length === 1 ? 'save' : 'saves'}`;
      h.style.order = i * 1000;
      mine.forEach((r, k) => { r.style.order = i * 1000 + k + 1; r.classList.toggle('fs-shut', !isOpen); });
    });
  }
  setInterval(async () => {
    const rows = [...document.querySelectorAll('.editor-screen .list-row')].filter(keyOf);
    if (!rows.length) { stories = null; return; }
    stories ??= { list: metas() };
    const list = await stories.list;
    if (!rows[0].isConnected) return;
    if (stories.count !== undefined && stories.count !== rows.length) { document.querySelectorAll('.fs-story').forEach(h => h.remove()); stories = { list: metas(), first: true, count: rows.length }; return; } // one was deleted
    stories.count = rows.length;
    shelf(list, rows);
    for (const r of rows) {
      if (r.querySelector('.fc-save') || r.classList.contains('fs-shut')) continue; // closed stories aren't read until you open them
      const [id, slot] = keyOf(r), m = list.find(m => m.worldId === id && m.slot === slot);
      if (!m) continue;
      const line = el('div', { className: 'muted fc-save' }), chip = CHIP[slot] ?? CHIPS[KIND(m)];
      if (chip) line.append(el('span', { className: 'fs-chip', textContent: chip }));
      r.firstElementChild.append(line);
      info(m).then(s => { line.append(s.line); return s.pic(); }).then(url => { if (url && r.isConnected) r.firstElementChild.append(el('img', { className: 'fc-shot', src: url, alt: '' })); }, e => console.warn('[saves]', e));
    }
  }, 500);
  let menuAsked = null;
  setInterval(async () => {
    const menu = document.querySelector('.menu-backdrop>.menu-buttons');
    if (!menu || !ready()) { menuAsked = null; return; }
    if (menuAsked === menu) return;
    menuAsked = menu;
    const m = (await metas())[0], i = m && await info(m).catch(() => null);
    if (!i || !menu.isConnected || menu.querySelector('.fs-go')) return;
    menu.prepend(el('button', { className: `${menu.querySelector('button').className} fs-go`, title: i.line, onclick: e => { e.currentTarget.disabled = true; load(m.worldId, m.slot).catch(x => { toast(`Couldn't load it: ${x.message}`); }).finally(() => { menuAsked = null; }); } }, 'Continue', el('small', { textContent: `${m.scenarioName}, day ${dayOf(m.gameTimeSecs)}` })));
  }, 500);

  document.head.append(el('style', { textContent: `
.fs-point{display:grid;grid-template-columns:84px 1fr;gap:10px;padding:8px 0;border-top:1px solid var(--border)}
.fs-point img{width:84px;height:62px;object-fit:cover;object-position:50% 25%;border-radius:6px;background:var(--bg)}.fs-point img:not([src]){visibility:hidden}
.fs-point small{display:block}
.fx-full.fs-back{background:radial-gradient(circle,#1b2036,#05060c 75%);cursor:default;z-index:99995}
.fs-back>div{display:grid;justify-items:center;gap:8px;z-index:1;color:#e8ecff;font-family:var(--ui-font)}
.fs-back i{font:normal 110px/1 sans-serif;color:#9db4ff;animation:fs-turn 2.4s cubic-bezier(.4,0,.2,1) both}
.fs-back b{font-size:42px}.fs-back span{font-size:18px;opacity:.8}
@keyframes fs-turn{from{rotate:0deg;opacity:0}to{rotate:-720deg;opacity:1}}
@media (prefers-reduced-motion:reduce){.fs-back i{animation:none}}
.fs-shelf{display:flex!important;flex-direction:column;max-width:none!important}
.fs-story{display:flex;align-items:center;gap:14px;padding:8px 12px;border:1px solid var(--border);border-radius:10px;background:var(--bg2);cursor:pointer;margin-top:6px}
.fs-story:hover{border-color:var(--accent)}
.fs-pic{display:grid;place-items:center;width:108px;height:66px;flex:none;border-radius:8px;overflow:hidden;background:color-mix(in srgb,var(--accent) 18%,var(--bg));color:var(--accent);font-size:30px;font-weight:700}
.fs-pic img{width:100%;height:100%;object-fit:cover;object-position:50% 25%}
.fs-story>div{flex:1;min-width:0}.fs-story b{display:block;font-size:19px;color:var(--accent)}.fs-story small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fs-num{white-space:nowrap;opacity:.8}
.fs-shelf .list-row{margin-left:28px}.fs-shelf .fs-shut{display:none!important}
.fs-chip{margin-right:8px;padding:1px 8px;border-radius:999px;border:1px solid var(--border);font-size:12px}
.fs-go small{display:block;font-size:.62em;opacity:.75;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}` }));
})();
