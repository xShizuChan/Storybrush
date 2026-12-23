// The map: painted ground, readable names, icons, your own pins, and a marker for the quest you follow.
// The installer lets the game's one map function (used by the big map and the minimap) ask here for ground and drawing.
(() => {
  const { el, check, options, refresh, tab } = window.__modMenu;
  const { near, slot, put, guard } = window.__sceneImages;
  const opt = options({ ownMap: true, mapIcons: true, mapQuest: true, mapPins: true, mapFog: true, mapFaces: true });
  window.__mapOwn = opt.ownMap;

  // ---- Ground ----
  const GROUND = { grass: 'grass-02', undergrowth: 'undergrowth-18', dirt: 'dirt-17', mud: 'mud-10', sand: 'sand-07', gravel: 'gravel-03', rock: 'rock-01', snow: 'snow-08', cobblestone: 'cobblestone-02',
    'flagstone-light': 'flagstone-14', 'flagstone-dark': 'flagstone-08', asphalt: 'asphalt-12', concrete: 'concrete-09', floorboards: 'floorboards-02', parquet: 'parquet-03', 'tile-marble': 'stone_tile-20',
    'tile-slate': 'stone_tile-24', 'tile-ceramic': 'ceramic_tile-12', 'tile-ceramic-turquoise': 'ceramic_tile-17', 'carpet-red': 'carpet-01', 'carpet-blue': 'carpet-08', 'carpet-green': 'carpet-11',
    'metal-deck': 'metal_deck-13', 'tech-panel': 'tech_panel-07', 'bio-mold': 'organic-12', 'bio-slime-purple': 'organic-02', 'crystals-green': 'crystal-06', 'crystals-purple': 'crystal-13', 'crystals-red': 'crystal-17' };
  const SIZE = 256, tiles = {}; // ground name -> small canvas of its texture, once loaded
  for (const [name, file] of Object.entries(GROUND)) {
    const img = new Image();
    img.onload = () => {
      const c = tiles[name] = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
      c.getContext('2d').drawImage(img, 0, 0, SIZE, SIZE);
    };
    img.src = new URL(`forge-floors/${file}.webp`, document.baseURI).href;
  }
  const patterns = new WeakMap(), paintings = new WeakSet(); // drawing surface -> { ground: pattern }; finished wilderness tiles
  function snap(ctx) { // tiles drawn at half pixels leave thin lines between them, so they're moved to whole ones
    ctx.drawImage = (...a) => {
      const draw = (...b) => CanvasRenderingContext2D.prototype.drawImage.apply(ctx, b), [img, x, y, w, h] = a;
      if (!paintings.has(img)) return draw(...a);
      const k = ctx.getTransform().a, on = v => Math.round(v * k) / k;
      draw(img, on(x), on(y), on(x + w) - on(x), on(y + h) - on(y));
    };
  }
  window.__mapFill = guard(thing => {
    const name = thing?.groundTexture ?? thing?.texture, [ctx, w, view] = window.__mapView ?? [];
    if (!opt.ownMap || !ctx || !tiles[name] || thing.groundColor) return; // the game's own flat color
    if (!patterns.has(ctx)) { patterns.set(ctx, {}); snap(ctx); }
    const p = patterns.get(ctx)[name] ??= ctx.createPattern(tiles[name], 'repeat');
    const cells = 2 ** Math.ceil(Math.log2(150 / view.scale)), k = cells * view.scale / SIZE; // keeps about the same detail at every zoom
    p.setTransform(new DOMMatrix([k, 0, 0, k, view.ox, view.oy + w.gridSize[1] * view.scale]));
    return p;
  });

  // The wilderness comes as one small picture per 32x32 tile, one dot per cell. This paints it with textures and soft edges.
  const N = 32, PX = 8, made = new Set(), areas = new Map();
  let tilesOf = null;
  window.__mapTile = guard((tile, key) => {
    const d = tile.from, w = window.__mapView?.[1], un = w?.unbounded;
    if (!d?.ground || !un) return;
    const id = `${w.scenarioName}|${w.rngSeed}`;
    if (tilesOf !== id) { tilesOf = id; made.clear(); areas.clear(); } // another world
    const [tx, ty] = String(key).split(',').map(Number), sums = {};
    d.area.forEach((a, i) => { const s = sums[d.areas[a]] ??= [0, 0, 0]; s[0] += tx * N + i % N; s[1] += ty * N + Math.floor(i / N); s[2]++; });
    areas.set(key, sums);
    const own = tile.canvas, kinds = d.grounds.map(g => (un.areas[g.area]?.grounds[g.index] ?? un.startGround)?.texture ?? un.startGround?.texture);
    if (!kinds.every(k => tiles[k])) return;
    const size = N * PX, out = Object.assign(document.createElement('canvas'), { width: size, height: size }), g = out.getContext('2d');
    const layer = Object.assign(document.createElement('canvas'), { width: size, height: size }), l = layer.getContext('2d');
    const dots = Object.assign(document.createElement('canvas'), { width: N, height: N }), m = dots.getContext('2d');
    const paint = (has, fill) => { // fills the cells where has(i) is true, with blurred edges
      m.clearRect(0, 0, N, N);
      m.fillStyle = '#000';
      for (let i = 0; i < N * N; i++) if (has(i)) m.fillRect(i % N, N - 1 - Math.floor(i / N), 1, 1);
      l.globalCompositeOperation = 'source-over';
      l.clearRect(0, 0, size, size);
      l.drawImage(dots, 0, 0, size, size);
      l.globalCompositeOperation = 'source-in';
      fill();
      g.drawImage(layer, 0, 0);
    };
    const texture = k => () => l.drawImage(tiles[k], 0, 0, size, size);
    g.drawImage(tiles[kinds[0] ?? 'grass'], 0, 0, size, size);
    kinds.forEach((k, n) => { if (n) paint(i => d.ground[i] === n, texture(k)); });
    g.shadowColor = '#24160acc'; // paths: lighter than any ground, with a dark edge
    g.shadowBlur = 5;
    if (tiles.dirt) paint(i => d.paths[i], () => { texture('dirt')(); l.globalCompositeOperation = 'source-atop'; l.fillStyle = 'rgba(255,233,184,.6)'; l.fillRect(0, 0, size, size); });
    g.shadowBlur = 0;
    paint(i => d.media[i], () => l.drawImage(own, 0, 0, size, size)); // water, cliffs: the game's colors
    tile.own = own;
    tile.painted = out;
    paintings.add(out);
    if (opt.ownMap) tile.canvas = out;
    made.add(tile);
  });

  // ---- Names and icons ----
  const ICONS = [['🍺', /\b(inn|tavern|pub|alehouse|bar)\b/], ['⚒️', /smith|forge\b|armou?r|foundry/], ['⛪', /chapel|church|temple|cathedral|abbey|monastery/], ['🕯️', /shrine|altar/], ['🪦', /grave|cemetery|crypt|tomb|barrow|mausoleum/],
    ['⛺', /camp\b|tent|bivouac/], ['🛒', /market|shop|store\b|stall|bazaar|trader|merchant|chandler|grocer/], ['🛡️', /watch|guard|barrack|garrison|gatehouse|police/], ['🏰', /castle|keep\b|fort|hold\b|palace|stronghold/],
    ['🌾', /farm|field|barley|granary|barn|harvest|orchard/], ['⚙️', /\bmill\b|workshop|factory|loom|weaver/], ['💧', /\bwell\b|spring|pond|lake|fountain/], ['🌿', /herb|apothecary|garden|alchem/], ['💊', /hospital|clinic|healer|infirmary|medical/],
    ['📚', /library|school|academy|archive/], ['🗿', /stone\b|monolith|ruin|statue|obelisk/], ['🕳️', /cave|mine\b|undercroft|dungeon|cellar|burrow|hollow|roost/], ['🌉', /bridge|crossing|ford\b/], ['⚓', /dock|harbou?r|port\b|pier/],
    ['🌲', /forest|wood\b|thicket|grove|copse/], ['🗼', /tower|lighthouse|lookout/], ['🔥', /charcoal|clamp|campfire|bonfire/], ['🚀', /hangar|shuttle|spaceport|airlock|bridge deck/], ['🏠', /house|cottage|cabin|hut|home|bothy|lodge|manor|hall\b|shelter|apartment/]];
  const iconOf = (...names) => { for (const n of names) if (n) { const t = n.toLowerCase(); for (const [i, r] of ICONS) if (r.test(t)) return i; } };
  const inside = (r, p) => p[0] >= r.position[0] && p[1] >= r.position[1] && p[0] < r.position[0] + r.size[0] && p[1] < r.position[1] + r.size[1];
  const middle = r => [r.position[0] + r.size[0] / 2, r.position[1] + r.size[1] / 2];
  const at = e => [e.pos[0] + e.size[0] / 2, e.pos[1] + e.size[1] / 2];
  const pocketOf = (w, p) => w.regions.find(r => r.pocket && inside(r, p)) ?? null;
  const plane = w => w.player ? pocketOf(w, at(w.player)) : null;
  function outdoors(w, p) { // a place upstairs or in a cellar is shown at the building it belongs to
    for (let i = 0; i < 5; i++) {
      const pocket = pocketOf(w, p), home = pocket && w.regions.find(r => r.id === pocket.pocket.anchor);
      if (!home) return p;
      p = middle(home);
    }
    return p;
  }

  // The next open step of the quest you follow, matched to a place or person it names.
  let questCache = {};
  function questStep(w) { // in words
    const id = w.trackedQuest?.id ?? w.trackedQuestId, q = w.quests?.find(x => x.id === id && x.status === 'active') ?? w.quests?.find(x => x.status === 'active'); // the game keeps the quest itself while you play, and its id in a save
    const step = n => { if (!n || n.current >= n.target) return null; for (const p of n.prerequisites ?? []) { const s = step(p); if (s) return s; } return n.text; };
    let text = null;
    for (const o of q?.objectives ?? []) if ((text = step(o.root))) break;
    return text;
  }
  function questSpot(w) {
    const text = questStep(w);
    if (!text) return null;
    const key = `${text}|${w.regions.length}|${w.entities.length}`;
    if (questCache.key !== key || questCache.w !== w || questCache.best?.e?.dead) {
      const low = text.toLowerCase(), spots = [];
      const add = (name, value) => { if (name?.length > 3 && low.includes(name.toLowerCase())) spots.push({ name, ...value }); };
      for (const s of w.unbounded?.sites ?? []) if (s.origin !== 'start') add(s.name, { p: [(s.tile[0] + s.tiles[0] / 2) * N, (s.tile[1] + s.tiles[1] / 2) * N] });
      for (const r of w.regions) add(r.name, { p: middle(r) });
      for (const e of w.entities) if (e.type === 'npc' && !e.dead && e.pos) add(e.name, { e });
      questCache = { key, w, text, best: spots.sort((a, b) => b.name.length - a.name.length)[0] };
    }
    const b = questCache.best;
    return b && { text, name: b.name, p: b.e ? at(b.e) : b.p };
  }

  // ---- Pins ----
  const pinKey = w => slot('forge-pins', w);
  let pins = { key: null, list: [] };
  function pinsOf(w) {
    const key = pinKey(w);
    if (pins.key !== key) { let list = []; try { list = JSON.parse(localStorage.getItem(key)) ?? []; } catch { } pins = { key, list }; }
    return pins.list;
  }
  const savePins = () => put(pins.key, JSON.stringify(pins.list));

  const toScreen = (w, v, p) => [v.ox + p[0] * v.scale, v.oy + (w.gridSize[1] - p[1]) * v.scale];
  const font = () => getComputedStyle(document.documentElement).getPropertyValue('--ui-font') || 'sans-serif';
  function text(g, s, x, y, color = '#fff8e8') {
    g.lineJoin = 'round';
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(12,14,22,.88)';
    g.strokeText(s, x, y);
    g.fillStyle = color;
    g.fillText(s, x, y);
  }
  function badge(g, icon, x, y, r, ring = '#fff8e8') {
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fillStyle = 'rgba(22,26,38,.92)';
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = ring;
    g.stroke();
    g.font = `${Math.round(r * 1.15)}px "Segoe UI Emoji",sans-serif`;
    g.fillStyle = '#fff';
    g.fillText(icon, x, y + r * .08);
  }
  function star(g, x, y, r) {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? r * .48 : r; g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); }
    g.closePath();
    g.lineJoin = 'round';
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(12,14,22,.9)';
    g.stroke();
    g.fillStyle = '#ffd34d';
    g.fill();
  }

  let big = null; // { w, v, canvas } of the open map
  function search() { // a box on the big map: type a name, click it, and you walk there
    const find = el('input', { placeholder: '🔍 Find a place', ariaLabel: 'Find a place', maxLength: 40 }), found = el('div', { id: 'fm-found' });
    const fill = () => {
      const t = find.value.trim().toLowerCase();
      found.replaceChildren(...places(big.w, 999).filter(p => p.name.toLowerCase().includes(t)).slice(0, 12).map(p => el('button', { type: 'button', textContent: `${p.icon} ${p.name} · ${toward(big.w, p.p)}`, title: 'Walk there',
        onclick: () => { big.canvas.closest('.modal')?.querySelector('.modal-close')?.click(); window.__helper.walk(p.p, p.name); } })));
      if (!found.children.length) found.append(el('span', { textContent: 'No place with that name here' }));
    };
    find.oninput = find.onfocus = fill;
    const box = el('div', { id: 'fm-search' }, find, found);
    for (const t of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'click', 'wheel', 'contextmenu']) box.addEventListener(t, e => { e.stopPropagation(); if (t === 'keydown' && e.key === 'Escape') find.blur(); }); // or typing "m" closes the map
    return box;
  }

  // What you've walked past stays clear on the map; the rest is dimmed.
  const CH = 8; // cells in one remembered square
  let seen = { key: null, set: new Set() };
  function seenOf(w) {
    const key = slot('forge-seen', w);
    if (seen.key !== key) { let list = []; try { list = JSON.parse(localStorage.getItem(key)) ?? []; } catch { } seen = { key, set: new Set(list) }; }
    return seen.set;
  }
  setInterval(() => {
    const w = window.__sceneImages.world;
    if (!w?.player?.pos || !document.querySelector('.game-root') || plane(w)) return;
    const set = seenOf(w), n = set.size, [x, y] = at(w.player).map(v => Math.floor(v / CH));
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (i * i + j * j < 11) set.add(`${x + i},${y + j}`);
    if (set.size !== n) put(seen.key, JSON.stringify([...set])); // one flat list, fine for tens of thousands of squares; pack it if a world ever gets bigger
  }, 2000);
  function fog(g, w, v, W, H) {
    const c = CH * v.scale, visited = window.__extras?.mem?.places ?? {};
    g.fillStyle = 'rgba(8,10,18,.5)';
    g.fillRect(0, 0, W, H);
    g.beginPath();
    for (const k of seenOf(w)) {
      const [cx, cy] = k.split(',').map(Number), [x, y] = toScreen(w, v, [cx * CH, (cy + 1) * CH]);
      if (x > -c && y > -c && x < W && y < H) g.rect(x - 1, y - 1, c + 2, c + 2);
    }
    for (const r of w.regions) if (visited[r.id] && !r.pocket) { const [x, y] = toScreen(w, v, [r.position[0], r.position[1] + r.size[1]]); g.rect(x, y, r.size[0] * v.scale, r.size[1] * v.scale); } // places you've been in before this was added
    g.globalCompositeOperation = 'destination-out';
    g.filter = `blur(${Math.round(Math.min(14, c / 2))}px)`;
    g.fill();
    g.filter = 'none';
    g.globalCompositeOperation = 'source-over';
  }

  // Faces: the portrait the game keeps for someone, as a web address. Asked for again later when it isn't made yet.
  const faces = new Map(), faceImgs = new Map();
  function faceOf(e) {
    const id = e.npcTemplate?.id ?? e.id;
    if (!faces.has(id)) faces.set(id, Promise.resolve().then(() => window.__artRead?.(id, 'portrait')).then(b => b?.size ? URL.createObjectURL(b) : null).catch(() => null).then(u => { if (!u) setTimeout(() => faces.delete(id), 60000); return u; }));
    return faces.get(id);
  }
  function faceImg(e) { // the same, ready to draw; null until it's loaded
    const id = e.npcTemplate?.id ?? e.id;
    if (!faceImgs.has(id)) {
      faceImgs.set(id, null);
      faceOf(e).then(u => { if (!u) return setTimeout(() => faceImgs.delete(id), 60000); const i = new Image(); i.onload = () => { faceImgs.set(id, i); if (big?.canvas.isConnected) overlay(); }; i.src = u; });
    }
    return faceImgs.get(id);
  }
  function overlay() {
    const { w, v, canvas } = big, box = canvas.parentElement;
    let over = box.querySelector('#fm-over');
    if (!over) {
      over = el('canvas', { id: 'fm-over' });
      canvas.after(over, el('div', { id: 'fm-hint', textContent: 'Click a spot to walk there. Scroll to zoom, drag to move. Right-click to add a pin.' }),
        search(), el('div', { id: 'fm-legend' }, ...[['◯', 'You'], ['★', 'Your quest'], ['◌', 'Not explored yet'], ['📍', 'Your pins']].flatMap(([i, t]) => [el('b', { textContent: i }), t])));
    }
    const dpr = devicePixelRatio || 1, W = canvas.clientWidth, H = canvas.clientHeight;
    if (over.width !== Math.round(W * dpr) || over.height !== Math.round(H * dpr)) { over.width = Math.round(W * dpr); over.height = Math.round(H * dpr); }
    const g = over.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const taken = [], family = font(), here = plane(w), s = v.scale;
    if (opt.mapFog && opt.ownMap && !here) fog(g, w, v, W, H);
    const free = b => b[2] > 0 && b[3] > 0 && b[0] < W && b[1] < H && !taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
    const put = (x, y, w2, h2) => { const b = [x - w2 / 2, y - h2 / 2, x + w2 / 2, y + h2 / 2]; return free(b) && (taken.push(b), true); };

    const marks = []; // drawn after the names, but their room is kept first
    if (w.player && opt.ownMap) { // a clear "you are here"
      const [x, y] = toScreen(w, v, at(w.player));
      taken.push([x - 12, y - 28, x + 12, y + 12]);
      marks.push(() => { g.beginPath(); g.arc(x, y, 9, 0, 7); g.lineWidth = 5; g.strokeStyle = 'rgba(12,14,22,.9)'; g.stroke(); g.lineWidth = 2.5; g.strokeStyle = '#7fe3ff'; g.stroke(); g.font = `700 12px ${family}`; text(g, 'You', x, y - 19, '#bff1ff'); });
    } else if (w.player) { const [x, y] = toScreen(w, v, at(w.player)); taken.push([x - 9, y - 9, x + 9, y + 9]); }
    if (opt.mapQuest) {
      const q = questSpot(w);
      const p = q && (here ? (inside(here, q.p) ? q.p : null) : outdoors(w, q.p));
      if (p) {
        const [x, y] = toScreen(w, v, p), [mx, my] = w.player ? toScreen(w, v, at(w.player)) : [x, y];
        taken.push([x - 12, y - 12, x + 12, y + 12]);
        marks.push(() => { // a dotted line from you to the star
          g.beginPath(); g.moveTo(mx, my); g.lineTo(x, y);
          g.setLineDash([2, 7]); g.lineCap = 'round'; g.lineWidth = 3; g.strokeStyle = '#ffd34dcc'; g.stroke();
          g.setLineDash([]); g.lineCap = 'butt';
          star(g, x, y, 11);
        });
      }
    }
    if (opt.mapPins) for (const pin of pinsOf(w)) {
      if ((pin.plane ?? null) !== (here?.id ?? null)) continue;
      const [x, y] = toScreen(w, v, pin.p);
      taken.push([x - 12, y - 12, x + 12, y + 12]);
      marks.push(() => { badge(g, pin.icon, x, y, 12, '#ff9ecb'); if (pin.note) { g.font = `600 12px ${family}`; text(g, pin.note.length > 28 ? pin.note.slice(0, 27) + '…' : pin.note, x, y + 21, '#ffd3e6'); } });
    }

    if (opt.ownMap) {
      const label = (name, p, { size, weight = 600, color, icon, dim, italic }) => {
        const [x, y] = toScreen(w, v, p), r = size * .85;
        if (x < -200 || y < -50 || x > W + 200 || y > H + 50) return;
        g.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${family}`;
        g.letterSpacing = italic ? '1.5px' : '0px';
        const tw = g.measureText(name).width + 10, th = size + 6, hasIcon = icon && opt.mapIcons;
        const drawIcon = hasIcon && put(x, y, r * 2 + 2, r * 2 + 2);
        g.globalAlpha = dim ? .72 : 1;
        for (const ty of drawIcon ? [y + r + size / 2 + 5, y - r - size / 2 - 5] : hasIcon ? [] : [y, y - size * 1.2, y + size * 1.2])
          if (put(x, ty, tw, th)) { text(g, name, x, ty, color); break; }
        g.letterSpacing = '0px';
        if (drawIcon) badge(g, icon, x, y, r);
        g.globalAlpha = 1;
      };
      const list = w.regions.filter(r => here ? r !== here && inside(here, r.position) : r.position[0] < 1 << 22);
      const area = r => r.size[0] * r.size[1];
      const depth = r => list.filter(o => o !== r && area(o) > area(r) && inside(o, middle(r))).length;
      const owners = w.unbounded?.owners ?? {};
      if (!here) for (const site of w.unbounded?.sites ?? []) {
        const mid = [(site.tile[0] + site.tiles[0] / 2) * N, (site.tile[1] + site.tiles[1] / 2) * N];
        if (site.origin === 'start') { if (s < 2.4) label(site.name, [mid[0], (site.tile[1] + site.tiles[1]) * N + 14 / s], { size: 17, weight: 700 }); continue; }
        if (s < 12) label(site.name, mid, { size: 13, icon: iconOf(site.name, site.kind) ?? '📍', dim: site.state !== 'realized' });
      }
      const size = Math.max(11, Math.min(16, s * 1.1));
      const named = list.map(r => ({ r, d: depth(r) })).sort((a, b) => a.d - b.d || area(b.r) - area(a.r));
      for (const { r, d } of named) {
        if (d === 0 && !here && !r.wall) { // a whole district: its name sits along the top edge
          if (s >= 1.6 && !(owners[r.id] && s < 5)) label(r.name, [middle(r)[0], r.position[1] + r.size[1] - 13 / s], { size: size + 2, color: '#ffe3a3' });
        } else if (s >= (d <= 1 ? 4 : 13) && r.size[0] * s > 26) label(r.name, middle(r), { size: d <= 1 ? size : size - 2, icon: d <= 1 ? iconOf(r.name) : undefined, dim: d > 1 });
      }
      if (!here && s < 9) { // forests, moors: from the parts of the land seen so far
        const total = {};
        for (const sums of areas.values()) for (const [id, [x, y, n]] of Object.entries(sums)) { const t = total[id] ??= [0, 0, 0]; t[0] += x; t[1] += y; t[2] += n; }
        for (const [id, [x, y, n]] of Object.entries(total)) { const a = w.unbounded.areas[id]; if (a?.name && n > 300) label(a.name, [x / n, y / n], { size: 15, weight: 500, italic: true, color: '#e7f2d0', dim: true }); }
      }
    }
    if (opt.ownMap && !here && s >= 1.5) for (const f of window.__mapFinds ?? []) { // small discoveries, marked by the game with a circle
      const [x, y] = toScreen(w, v, f.at);
      g.font = `500 11px ${family}`;
      for (const ty of [y - 14, y + 14]) if (put(x, ty, g.measureText(f.name).width + 12, 16)) { g.globalAlpha = .85; text(g, f.name, x, ty); g.globalAlpha = 1; break; }
    }
    const met = opt.mapFaces && s >= 3 && window.__extras?.mem?.met;
    if (met) for (const e of w.entities.filter(e => e.type === 'npc' && !e.dead && e.pos && met[e.name] && (pocketOf(w, at(e))?.id ?? null) === (here?.id ?? null)).slice(0, 40)) {
      const [x, y] = toScreen(w, v, at(e)), img = faceImg(e), r = 10; // people you've talked to
      if (x < -r || y < -r || x > W + r || y > H + r) continue;
      g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#1b2030'; g.fill(); g.clip();
      if (img) g.drawImage(img, 0, 0, img.width, img.width, x - r, y - r, r * 2, r * 2);
      else { g.font = `700 11px ${family}`; g.fillStyle = '#fff8e8'; g.fillText(e.name[0], x, y + 1); }
      g.restore(); g.beginPath(); g.arc(x, y, r, 0, 7); g.lineWidth = 1.5; g.strokeStyle = '#fff8e8'; g.stroke();
    }
    marks.forEach(f => f());
  }

  window.__mapDraw = guard(() => {
    const [ctx, w, v, how] = window.__mapView;
    if ('labels' in how) { // the big map
      big = { w, v, canvas: ctx.canvas };
      return overlay();
    }
    // The minimap: pins in view, and the quest star, kept at the rim when it's farther away.
    const R = ctx.canvas.width / ctx.getTransform().a / 2, here = plane(w);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (opt.mapPins) for (const pin of pinsOf(w)) {
      const [x, y] = toScreen(w, v, pin.p);
      if ((pin.plane ?? null) === (here?.id ?? null) && Math.hypot(x - R, y - R) < R) badge(ctx, pin.icon, x, y, 8, '#ff9ecb');
    }
    const q = opt.mapQuest && questSpot(w);
    if (q) {
      const target = here && !inside(here, q.p) ? null : here ? q.p : outdoors(w, q.p);
      if (target) {
        let [x, y] = toScreen(w, v, target);
        const d = Math.hypot(x - R, y - R), max = R - 13;
        if (d > max) { x = R + (x - R) / d * max; y = R + (y - R) / d * max; }
        star(ctx, x, y, d > max ? 6 : 8);
      }
    }
    ctx.restore();
 });

  // Right-click: a new pin. Click on a pin: change it. These run before the game sees the click.
  const PIN_ICONS = ['📍', '⭐', '❤️', '💰', '⚠️', '❓', '🏠', '🗝️', '⚔️', '🎣'];
  const onMap = e => big && e.target === big.canvas && big.canvas.isConnected;
  const spot = e => { const b = big.canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const pinAt = ([x, y]) => opt.mapPins && pinsOf(big.w).find(p => { const [a, b] = toScreen(big.w, big.v, p.p); return (p.plane ?? null) === (plane(big.w)?.id ?? null) && Math.hypot(a - x, b - y) < 14; });
  function editPin(pin, [x, y], fresh) {
    document.querySelector('#fm-pin')?.remove();
    const box = big.canvas.parentElement, note = el('input', { value: pin.note, maxLength: 60, placeholder: 'A note, if you like', ariaLabel: 'Note' });
    const close = () => { form.remove(); overlay(); };
    const icons = PIN_ICONS.map(i => el('button', { type: 'button', textContent: i, className: i === pin.icon ? 'on' : '', onclick: e => { pin.icon = i; icons.forEach(b => b.classList.toggle('on', b === e.target)); } }));
    const form = el('form', {
      id: 'fm-pin', onsubmit: e => {
        e.preventDefault();
        pin.note = note.value.trim();
        if (fresh) pinsOf(big.w).push(pin);
        savePins(); close(); refresh();
      },
    }, el('div', {}, ...icons), note, el('div', {}, el('button', { className: 'primary', textContent: fresh ? 'Add pin' : 'Save' }),
      fresh ? null : el('button', { type: 'button', textContent: 'Delete', onclick: () => { pins.list = pins.list.filter(p => p !== pin); savePins(); close(); refresh(); } }), el('button', { type: 'button', textContent: 'Cancel', onclick: close })));
    for (const t of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'click', 'wheel', 'contextmenu']) form.addEventListener(t, e => { e.stopPropagation(); if (t === 'keydown' && e.key === 'Escape') close(); });
    form.style.left = `${Math.max(8, Math.min(x - 130, box.clientWidth - 276))}px`;
    form.style.top = `${Math.max(8, Math.min(y + 18, box.clientHeight - 160))}px`;
    box.append(form);
    note.focus();
  }
  window.addEventListener('contextmenu', e => {
    if (!onMap(e) || !opt.mapPins) return;
    e.preventDefault(); e.stopPropagation();
    const [x, y] = spot(e), { w, v } = big, old = pinAt([x, y]);
    editPin(old ?? { icon: '📍', note: '', plane: plane(w)?.id ?? null, p: [(x - v.ox) / v.scale, w.gridSize[1] - (y - v.oy) / v.scale] }, [x, y], !old);
  }, true);
  let held = null;
  window.addEventListener('pointerdown', e => {
    held = onMap(e) && e.button === 0 ? pinAt(spot(e)) : null;
    if (held) e.stopPropagation();
    else if (onMap(e)) document.querySelector('#fm-pin')?.remove();
  }, true);
  window.addEventListener('pointerup', e => {
    if (!held || !onMap(e)) return;
    e.stopPropagation();
    editPin(held, spot(e), false);
    held = null;
  }, true);

  // ---- Getting around: the big map from the minimap, and "42 steps northeast" ----
  const openMap = () => document.querySelector('.map-modal') || document.querySelector('[data-tut="journal"]')?.nextElementSibling?.click();
  const DIRS = ['east', 'northeast', 'north', 'northwest', 'west', 'southwest', 'south', 'southeast']; // the world's y goes up
  function toward(w, p) {
    const me = at(w.player), d = Math.round(Math.hypot(p[0] - me[0], p[1] - me[1]));
    return d < 2 ? 'right here' : `${d} steps ${DIRS[(Math.round(Math.atan2(p[1] - me[1], p[0] - me[0]) / (Math.PI / 4)) + 8) % 8]}`;
  }
  function places(w, most = 8) { // named places on this level, the nearest first
    const here = plane(w), me = at(w.player), far = r => Math.hypot(middle(r)[0] - me[0], middle(r)[1] - me[1]);
    const sites = here ? [] : (w.unbounded?.sites ?? []).filter(s => s.name && s.origin !== 'start').map(s => ({ name: s.name, icon: iconOf(s.name, s.kind) ?? '📍', p: [(s.tile[0] + s.tiles[0] / 2) * N, (s.tile[1] + s.tiles[1] / 2) * N] }));
    return [...w.regions.filter(r => r.name && (here ? r !== here && inside(here, r.position) : !r.pocket && r.position[0] < 1 << 22) && !inside(r, me)).map(r => ({ name: r.name, icon: iconOf(r.name) ?? '•', p: middle(r) })), ...sites]
      .sort((a, b) => Math.hypot(a.p[0] - me[0], a.p[1] - me[1]) - Math.hypot(b.p[0] - me[0], b.p[1] - me[1])).slice(0, most);
  }
  const where = w => { const me = at(w.player); return w.regions.filter(r => r.name && inside(r, me)).sort((a, b) => a.size[0] * a.size[1] - b.size[0] * b.size[1])[0]?.name; }; // the smallest named place around you
  function quest(w) { // where the quest star is, in words
    const q = w.quests && questSpot(w), here = plane(w), p = q && (here ? (inside(here, q.p) ? q.p : null) : outdoors(w, q.p));
    return q && { ...q, to: p, where: p ? toward(w, p) : 'not on this level' }; // to: where to walk on this level, if anywhere
  }
  setInterval(() => { // the minimap is the game's; this button is added to it again whenever the game rebuilds it
    const wrap = document.querySelector('.minimap-wrap');
    if (!wrap || wrap.querySelector('#fm-open')) return;
    const open = el('button', { id: 'fm-open', className: 'small', textContent: '⤢', title: 'Open the big map (M). A right-click on the minimap does the same', ariaLabel: 'Open the big map', onclick: openMap });
    for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click']) open.addEventListener(t, e => e.stopPropagation()); // or the minimap under it walks you there
    wrap.append(open);
  }, 1000);
  window.addEventListener('contextmenu', e => { if (e.target.closest?.('.minimap-wrap')) { e.preventDefault(); e.stopPropagation(); openMap(); } }, true);
  window.__map = { openMap, toward, places, quest, step: questStep, where, faceOf };

  function apply() {
    window.__mapOwn = opt.ownMap;
    for (const t of made) t.canvas = opt.ownMap ? t.painted : t.own;
    if (big?.canvas.isConnected) overlay();
  }
  tab('Map', () => {
    const w = window.__sceneImages.world, q = w?.quests && questSpot(w), list = w?.player ? pinsOf(w) : [];
    return [
      check(opt, 'ownMap', 'Painted map with clear names', apply),
      check(opt, 'mapIcons', 'Icons for inns, shops, shrines and more', apply),
      check(opt, 'mapQuest', 'A star where your quest goes next', apply),
      check(opt, 'mapPins', 'My pins', apply),
      check(opt, 'mapFog', "Dim the land you haven't walked through yet", apply),
      check(opt, 'mapFaces', "Faces of people you've talked to", apply),
      q ? el('p', { textContent: `★ ${q.text} (${q.name})` }) : null,
      el('h3', { textContent: 'My pins' }),
      ...list.map(p => el('div', { className: 'fm-row' }, el('span', { textContent: `${p.icon} ${p.note || 'No note'}` }),
        el('button', { className: 'small', textContent: 'Delete', onclick: () => { pins.list = pins.list.filter(x => x !== p); savePins(); apply(); refresh(true); } }))),
      list.length ? null : el('p', { className: 'mm-dim', textContent: 'Open the map (M) and right-click anywhere to add one.' }),
    ].filter(Boolean);
  });
  document.head.append(el('style', { textContent: `
#fm-over{position:absolute;left:0;top:0;width:100%;height:min(70vh,720px);pointer-events:none}
#fm-open{position:absolute;left:-2px;bottom:-2px;width:30px;height:30px;padding:0;border-radius:50%;z-index:3;font-size:17px;line-height:1;pointer-events:auto}
#fm-legend{position:absolute;right:12px;bottom:10px;display:flex;gap:5px 6px;align-items:center;font-size:12px;color:#fff8e8;background:#10131bb0;border-radius:8px;padding:4px 10px;pointer-events:none}
#fm-legend b{color:#ffd34d;margin-left:8px}#fm-legend b:first-child{margin-left:0;color:#7fe3ff}
#fm-search{position:absolute;left:12px;top:52px;width:250px;z-index:4;display:grid;gap:4px}
#fm-search input{box-sizing:border-box;width:100%;background:#10131be0;color:#fff8e8;border:1px solid var(--border);border-radius:10px;padding:7px 10px;font:inherit}
#fm-found{display:none;gap:2px;max-height:330px;overflow:auto;padding:4px;border-radius:10px;background:#10131bf0}
#fm-search:focus-within #fm-found{display:grid}
#fm-found button{text-align:left;padding:5px 8px;border-radius:7px;font-size:13px}
#fm-found span{padding:5px 8px;font-size:13px;color:#fff8e8}
#fm-hint{position:absolute;left:12px;bottom:10px;font-size:12px;color:#fff8e8;background:#10131bb0;border-radius:8px;padding:4px 10px;pointer-events:none}
#fm-pin{position:absolute;width:268px;box-sizing:border-box;padding:12px;display:grid;gap:8px;background:var(--panel);border:1px solid var(--accent);border-radius:14px;box-shadow:0 12px 40px #000a;z-index:5}
#fm-pin div{display:flex;flex-wrap:wrap;gap:4px}
#fm-pin div:first-child button{width:44px;padding:4px 0;font-size:17px}
#fm-pin .on{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 25%,var(--panel2))}
#fm-pin input{width:100%;box-sizing:border-box;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:7px;font:inherit}
.fm-row{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:6px 0}` }));
})();
