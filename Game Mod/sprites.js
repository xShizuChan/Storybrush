// New walking sprites for Anywhere RPG, drawn through the bridge. They're in the F7 menu.
// The installer exposes the game's sprite catalog (window.__spriteCatalog) and adds window.__customSheets to its lookup.
// Sheets are kept in the game's own data folder (forge-sprites/), so they work later without the bridge.
(() => {
  const { young, refusal, look, full, worn, near, toast, ADULT, OFFLINE, bridge, turn, down, put } = window.__sceneImages;
  const { el, check, pick, options, refresh, tab } = window.__modMenu;
  const sheets = window.__customSheets = {};
  const store = window.vivarium, DEPTH = 'forge-3d-'; // how the ids of 3D sheets begin
  const DIR = 'forge-sprites/';
  const opt = options({ people: 'Pixel art', onChange: true, outfits: true, everyone: false, speed: 'Easy on my PC', tidied: false });
  // Outfit -> sheet, so changing back into old clothes doesn't need a new drawing.
  const closet = JSON.parse(localStorage.getItem('forge-closet') || '{}'), hanger = (e, text, style = opt.people) => `${e.name}|${text}${style === '3D' ? '|3D' : ''}`;
  const wearing = e => look(e) + (opt.outfits && worn(e) ? `, wearing ${worn(e)}` : '');
  const isPerson = e => (e.type === 'npc' || e.type === 'player') && !e.dead;
  const own = e => e.animationId?.startsWith('forge-');
  const oldStyle = e => own(e) && e.animationId.startsWith(DEPTH) !== (opt.people === '3D');
  const stock = e => own(e) ? e.stockSprite : e.animationId;
  const isAnimal = e => { const c = window.__spriteCatalog?.[stock(e)]; return !!c && (c.quadruped || c.body === 'animal'); };

  function register(id, data) {
    sheets[id] = `${URL.createObjectURL(new Blob([data], { type: 'image/png' }))}#${id}-${data.byteLength ?? data.size ?? data.length}`; // see __artUrl
    window.__spriteCatalog[id] = { archetype: id, description: 'drawn by Forge', unlisted: true };
  }

  const queue = [], busy = new Set(); // entity ids waiting or drawing
  let working = false, rest = 0;
  function wear(e, id) {
    if (!own(e)) { e.stockSprite = e.animationId; e.stockColor = e.spriteColor; }
    e.animationId = id;
    e.spriteColor = undefined;
  }
  // Your own look is yours to rewrite, so only the new words count. Other people stay as young as the game made them.
  const reason = (e, text) => young({ ...e, npcTemplate: undefined, physicalDescription: text }) || (e.type === 'player' ? null : young(e));
  function draw(e, text = wearing(e), quiet = false) {
    const say = m => quiet ? console.info('[sprites]', e.name, m) : toast(m);
    if (!text) return say(`${e.name} has no look to draw yet`);
    if (busy.has(e.id)) return;
    const why = reason(e, text), safe = !!why;
    if (safe && ADULT.test(text)) return say(`Not drawn: ${refusal({ ...e, npcTemplate: undefined, physicalDescription: text }, text, why)}`);
    const before = quiet && closet[hanger(e, text)];
    if (before && sheets[before]) return wear(e, before);
    busy.add(e.id);
    queue.push({ e, text, safe, say });
    refresh();
    work();
  }

  async function work() {
    if (working) return;
    working = true;
    for (let job; (job = queue.shift());) {
      const { e, text, safe, say } = job, style = opt.people, place = hanger(e, text); // as chosen now, even if that changes while it draws
      try {
        const res = await bridge('/sprite', { look: full(e, text, '', safe), gender: e.gender, safe, style });
        if (!res.ok) throw new Error((await res.json()).error);
        const data = await res.arrayBuffer(), id = (style === '3D' ? DEPTH : 'forge-') + crypto.randomUUID().slice(0, 13);
        await store.storeWrite(`${DIR}${id}.png`, data);
        register(id, data);
        wear(e, id);
        closet[place] = id;
        put('forge-closet', JSON.stringify(closet));
        say(`${e.name} has a new sprite`);
      } catch (err) {
        say(err instanceof TypeError ? OFFLINE : `${e.name}: ${err.message}`);
        if (await down()) { tried.delete(e); rest = Date.now() + 30000; } // not this person's fault
      }
      busy.delete(e.id);
      refresh();
    }
    working = false;
  }

  function reset(e) {
    if (!own(e)) return;
    e.animationId = e.stockSprite;
    e.spriteColor = e.stockColor;
    refresh();
  }

  // Watch for changed looks (shapeshifting, new outfits) and, if asked, for people without a new sprite.
  let loaded = false;
  const gone = new Set();
  const seen = new WeakMap(); // entity -> the look it had
  let tried = new WeakSet();
  setInterval(() => {
    const w = window.__sceneImages.world;
    if (!w?.player) return;
    const fresh = []; // people nearby who don't have a new sprite yet
    for (const e of w.entities) {
      if (!isPerson(e)) continue;
      // Only you and your party redraw for clothes; everyone else only when they really change.
      const now = e === w.player || w.followers?.some(f => (f.id ?? f) === e.id) ? wearing(e) : look(e), before = seen.get(e);
      if (!busy.has(e.id)) seen.set(e, now); // still drawing the last change: look again when that's done
      const id = e.animationId;
      if (loaded && own(e) && !sheets[id] && e.stockSprite && !gone.has(id)) { // was its file deleted? Then back to the game's sprite
        gone.add(id);
        store.storeSize(`${DIR}${id}.png`).then(n => { if (n === 0) for (const x of w.entities) if (x.animationId === id) reset(x); }, () => {});
      }
      if (isAnimal(e) && !own(e)) continue;
      if (before && now && now !== before && opt.onChange) draw(e, now, true);
      else if ((opt.everyone && !own(e) || opt.onChange && oldStyle(e)) && !tried.has(e) && !busy.has(e.id) && near(w, e) && now) fresh.push(e);
    }
    // The nearest first, one at a time, so a crowded new place doesn't keep the graphics card busy for minutes.
    const away = e => Math.hypot(e.pos[0] - w.player.pos[0], e.pos[1] - w.player.pos[1]);
    const next = fresh.sort((a, b) => away(a) - away(b)).find(e => sheets[closet[hanger(e, seen.get(e))]]) ?? fresh[0]; // already drawn once: no need to wait
    window.__peopleWaiting = fresh.length > 0;
    if (next && !working && Date.now() > rest && (sheets[closet[hanger(next, seen.get(next))]] || turn({ fast: opt.speed === 'As fast as possible' }))) {
      tried.add(next);
      if (oldStyle(next) && sheets[next.animationId]) { // hang it up, so it comes back with its style
        closet[hanger(next, seen.get(next), next.animationId.startsWith(DEPTH) ? '3D' : 'Pixel art')] = next.animationId;
        put('forge-closet', JSON.stringify(closet));
      }
      draw(next, seen.get(next), true);
    }
  }, 2000);

  const moves = window.__moves;
  const tryOut = [['Jump', 'jump'], ['Dance', 'dance'], ['Bow', 'bow'], ['Cheer', 'cheer'], ['Attack', 'attack'], ['Cast', 'cast']];
  tab('Sprites', () => {
    const w = window.__sceneImages.world;
    if (!w?.player) return [el('p', { textContent: 'Load or start a game first.' })];
    const away = e => Math.hypot(e.pos[0] - w.player.pos[0], e.pos[1] - w.player.pos[1]);
    return [
      pick(opt, 'people', 'New sprites', ['Pixel art', '3D'], () => { tried = new WeakSet(); refresh(true); }),
      el('p', { className: 'mm-dim', textContent: opt.people === '3D' ? 'Smooth figures, seen from all eight sides. They take two drawings each.' + (opt.onChange ? ' Whoever has a sprite from this mod gets a new one, one at a time.' : '') : '3D makes smooth figures that are seen from all eight sides.' }),
      check(opt, 'onChange', "Draw a new sprite when someone's look changes", () => refresh(true)),
      check(opt, 'outfits', 'Change my sprite when I change clothes'),
      check(opt, 'everyone', 'Draw new sprites for everyone I meet'),
      el('p', { className: 'mm-dim', textContent: 'Everyone keeps the same hair, eyes and clothes in all pictures. With this one on, they walk around looking like that too.' }),
      el('h3', { textContent: 'Movement' }),
      check(moves.opt, 'breathe', 'Breathe while standing still'),
      check(moves.opt, 'actions', 'Move when attacking, casting, getting hurt, dancing and talking'),
      el('p', { className: 'mm-dim', textContent: 'Try one on yourself, just for fun:' }),
      el('div', { className: 'mm-row' }, ...tryOut.map(([textContent, m]) => el('button', { className: 'small', textContent, onclick: () => moves.play(w.player, m) }))),
      el('h3', { textContent: 'Sprites near you' }),
      ...w.entities.filter(e => isPerson(e) && !(isAnimal(e) && !own(e)) && (e === w.player || near(w, e)))
        .sort((a, b) => (b === w.player) - (a === w.player) || away(a) - away(b))
        .map(e => {
          const text = el('textarea', { value: look(e), rows: 2, ariaLabel: `${e.name}'s look` });
          const go = el('button', { className: 'small', textContent: busy.has(e.id) ? 'Drawing...' : 'New sprite', disabled: busy.has(e.id), onclick: () => {
            const t = text.value.trim();
            if (t && t !== look(e) && !(reason(e, t) && ADULT.test(t))) { e.physicalDescription = t; seen.delete(e); } // the game master sees the new look too
            draw(e, t === look(e) ? wearing(e) : t);
          } });
          return el('section', {}, el('b', { textContent: e === w.player ? `${e.name} (you)` : e.name }), text, look(e) ? el('p', { className: 'mm-dim', textContent: `Drawn as: ${full(e)}` }) : '',
            el('div', { className: 'mm-row' }, go, ...(own(e) && e.stockSprite ? [el('button', { className: 'small', textContent: 'Original sprite', onclick: () => reset(e) })] : [])));
        })];
  });

  // Bring back saved sheets. The catalog exists once the game's own script has run.
  window.__spritesReady = (async () => {
    while (!window.__spriteCatalog) await new Promise(r => setTimeout(r, 50));
    const names = await store.storeList(DIR).catch(() => []), BAKED = 'baked/sheet-normals';
    if (!opt.tidied) { // older versions left a copy behind at every start
      for (const n of await store.storeList(BAKED).catch(() => [])) if (n.startsWith('char-forge-')) await store.storeDelete(`${BAKED}/${n}`).catch(() => {});
      opt.tidied = true;
    }
    await Promise.all(names.map(async n => {
      const id = String(n).match(/forge-[\w-]+(?=\.png$)/)?.[0];
      const data = id && await store.storeRead(`${DIR}${id}.png`);
      if (data) register(id, data);
    }));
    loaded = true;
    return Object.keys(sheets).length;
  })().catch(e => console.warn('[sprites]', e));
})();
