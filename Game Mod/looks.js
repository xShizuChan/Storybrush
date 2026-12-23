// Looks: interface themes, picture filters, drifting particles and map styles. Nothing here needs Forge.
(() => {
  const { el, check, pick, options, refresh, tab } = window.__modMenu;
  const opt = options({ design: 'Modern', theme: 'Original', myBack: '#1a1530', myAccent: '#ff9ecb', filter: 'Original', particles: 'Off', mapStyle: 'Original', vignette: false, bars: false, glass: false, hud: 100, text: 100, props: 'Anime' });
  const NAMES = ['bg', 'bg2', 'panel', 'panel2', 'border', 'text', 'text-dim', 'accent', 'accent2', 'danger'];
  const THEMES = {
    Original: null,
    Midnight: ['#0b1020', '#111830', '#161f3d', '#1f2b52', '#3a4a7d', '#e3e9ff', '#9aa8d4', '#8fb4ff', '#6fd6c0', '#ff6b81'],
    'Pastel pink': ['#fff3f7', '#ffe9f1', '#ffe0eb', '#ffd2e2', '#e79ab8', '#52283a', '#8a5a6e', '#b02e64', '#2f7d5b', '#b3262e'],
    'Dark rose': ['#1d0f16', '#28141e', '#321a26', '#422333', '#75405a', '#ffe6ef', '#cf9fb3', '#ff8fb8', '#9fd6a8', '#ff5f6d'],
    Forest: ['#0e1610', '#142017', '#1a2a1e', '#233828', '#41614a', '#e4efdf', '#9fb59f', '#b6d36b', '#6fc28a', '#e0694f'],
    Royal: ['#150f22', '#1d152f', '#261b3e', '#332552', '#5c4690', '#efe8ff', '#b0a0d6', '#e9c15a', '#8fc7ff', '#ef5f78'],
    Parchment: ['#f4ead2', '#ede0c2', '#e8d9b6', '#dcc99f', '#a98d5c', '#33261a', '#6d5537', '#8a4b12', '#3d6b2f', '#a3281c'],
    'High contrast': ['#000000', '#000000', '#0a0a0a', '#1a1a1a', '#ffffff', '#ffffff', '#d6d6d6', '#ffe14d', '#5dff8f', '#ff7a7a'],
  };
  // My own: the player picks a background and a highlight; the rest is worked out so text stays readable.
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, k) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * k).toString(16).padStart(2, '0')).join('');
  const lum = h => rgb(h).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  const isLight = h => lum(h) > .18;
  function readable(color, back, least) { // moves a color toward black or white until it can be read on the background
    const to = isLight(back) ? '#000000' : '#ffffff';
    for (let k = 0; k <= 1; k += .05) if (contrast(mix(color, to, k), back) >= least) return mix(color, to, k);
    return to;
  }
  function myColors(back, accent) {
    const ink = isLight(back) ? '#000000' : '#ffffff';
    // On mid tones, panels move away from the text color, or neither black nor white text would be readable.
    const side = contrast(back, ink) < 7 ? (ink === '#000000' ? '#ffffff' : '#000000') : ink, panel2 = mix(back, side, .12);
    return [back, mix(back, side, .04), mix(back, side, .07), panel2, mix(back, ink, .3), readable(mix(ink, back, .08), panel2, 7), readable(mix(ink, back, .4), panel2, 4.5),
      readable(accent, panel2, 4.5), readable('#4fbf7f', panel2, 4.5), readable('#ff5f6d', panel2, 4.5)];
  }
  const colors = () => opt.theme === 'My own' ? myColors(opt.myBack, opt.myAccent) : THEMES[opt.theme] ?? (opt.design === 'Modern' ? MODERN_COLORS : null);

  const FILTERS = {
    Original: '', Vivid: 'saturate(1.35) contrast(1.06)', 'Golden hour': 'sepia(.28) saturate(1.3) brightness(1.04)',
    Storybook: 'saturate(.85) sepia(.18) contrast(.95) brightness(1.06)', Moonlit: 'saturate(.75) hue-rotate(12deg) brightness(.9) contrast(1.08)',
    'Soft pastel': 'saturate(.8) brightness(1.1) contrast(.88)', 'Dark fantasy': 'saturate(.7) contrast(1.2) brightness(.88)', 'Old film': 'grayscale(1) contrast(1.12)',
  };
  const MAPS = {
    Original: '', 'Old paper': 'sepia(.85) saturate(.9) brightness(1.15) contrast(.95)', 'Bright and clear': 'saturate(1.4) brightness(1.2)',
    Ink: 'grayscale(1) contrast(1.5) brightness(1.15)', Blueprint: 'grayscale(1) sepia(1) hue-rotate(175deg) saturate(2.6) brightness(.9)',
  };
  // Modern: soft rounded cards instead of the gold frames, bigger bars, a clean font. Uses the chosen colors.
  const MODERN_COLORS = ['#10131b', '#171b26', '#1b202d', '#262d3e', '#39435a', '#eef1f8', '#9ba6bd', '#ffc76b', '#6fdca4', '#ff6f7d'];
  const CARD = ':is(.hud-log,.player-hud,.party-hud,.cal-hud,.quest-hud,.action-bar,.hud-right,.hud-pill,.tooltip-panel,.roll-tooltip,.god-toolbar,.interact-input)';
  const BIG = ':is(.modal,.pause-menu,.menu-backdrop>.editor-screen,.screen-overlay>.editor-screen)';
  const FONT = '"Segoe UI Variable Text","Segoe UI",system-ui,"Noto Sans",sans-serif,"Segoe UI Emoji"';
  const modern = light => {
    const line = light ? '#0000001f' : '#ffffff1a', shade = light ? '#00000014' : '#ffffff0d', card = light ? 88 : 80;
    return `
:root{--ui-font:${FONT}!important}
${CARD}{background:color-mix(in srgb,var(--bg) ${card}%,transparent)!important;border:1px solid ${line}!important;border-image:none!important;border-radius:16px!important;box-shadow:0 8px 28px #0005!important;backdrop-filter:blur(14px) saturate(1.3)!important}
${BIG}{background:color-mix(in srgb,var(--bg) 96%,transparent)!important;border:1px solid ${line}!important;border-image:none!important;border-radius:20px!important;box-shadow:0 24px 80px #000a!important}
.modal-backdrop{backdrop-filter:blur(5px)}
.player-hud{width:calc(210px*max(1,var(--font-scale,1)));padding:10px 12px!important;gap:4px}
.player-hud .player-portrait{border:2px solid var(--accent)!important;border-image:none!important;box-shadow:0 4px 14px #0006!important}
.player-stats{width:100%;display:flex;flex-direction:column;gap:2px}
.player-hud .stat-line{display:flex;align-items:center;font-size:calc(13px*var(--font-scale,1));gap:8px}
.player-hud .stat-line:first-child{font-size:calc(15px*var(--font-scale,1));font-weight:650}
.player-hud .stat-bar{flex:1;width:auto;min-width:80px;height:9px;border-radius:6px;background:${light ? '#0002' : '#0007'};box-shadow:none}
.stat-bar>div{border-radius:6px}
.stat-bar-fill{background-image:linear-gradient(#fff5,#fff0 55%,#0002)!important}
.hud-log{padding:6px!important;font-size:calc(14px*var(--font-scale,1))}
.hud-log .log-controls{border-top:1px solid ${line}}
.hud-right-stack{gap:10px}
:is(.cal-hud,.quest-hud){padding:12px 14px!important}
.hud-pill{border-radius:999px!important;padding:5px 16px!important}
.action-bar{padding:8px 12px!important;gap:10px;border-radius:20px!important}
.action-bar .hud-icon-btn{border-radius:12px!important;transition:transform .12s ease-out,background .12s}
.action-bar .hud-icon-btn:hover{background:${shade};transform:translateY(-3px)}
.hotbar{gap:6px}
.hotbar-slot{background:${shade}!important;border:1px solid ${line}!important;border-radius:12px!important;transition:transform .12s ease-out,border-color .12s}
.hotbar-slot::before,.hotbar-slot::after{display:none!important}
.hotbar-slot:hover{transform:translateY(-3px);border-color:var(--accent)!important}
.hotbar-slot .kbd{font-size:10px;opacity:.65;color:var(--text)}
button:not(.hud-icon-btn,.player-portrait,.small){border-radius:10px}
button.small{border-radius:8px}
.btn-plate{background:${shade}!important;border:1px solid ${line}!important;border-image:none!important;border-radius:50%!important;box-shadow:none!important}
:is(input:not([type=checkbox],[type=range],[type=radio]),textarea,select){border-radius:10px}
.minimap-bezel{background:var(--accent)!important;opacity:.75}
.minimap-glass{box-shadow:inset 0 0 18px #0006!important}
.minimap::before,.minimap::after{display:none}
#mod-menu{border:1px solid ${line};border-radius:20px;box-shadow:0 24px 80px #000a;padding:18px}
*{scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--text) 30%,transparent) transparent}
@media (prefers-reduced-motion:reduce){.hotbar-slot,.hud-icon-btn{transition:none!important}}
`;
  };
  // One click: colors, art, filter and air together.
  const PLAIN = { design: 'Modern', theme: 'Original', filter: 'Original', particles: 'Off', mapStyle: 'Original', vignette: false, bars: false, glass: false, props: 'Anime' };
  const PRESETS = {
    'Cozy anime': { ...PLAIN, theme: 'Dark rose', particles: 'Cherry petals', filter: 'Vivid' },
    'Dark fantasy': { ...PLAIN, theme: 'Royal', filter: 'Dark fantasy', particles: 'Embers', vignette: true, props: 'Painted' },
    'Pixel retro': { ...PLAIN, theme: 'Midnight', filter: 'Vivid', mapStyle: 'Bright and clear', props: 'Pixel art' },
    Clean: PLAIN,
  };
  const ABOUT = { 'Cozy anime': 'Rose colors, petals, anime art', 'Dark fantasy': 'Purple and gold, embers, painted art', 'Pixel retro': 'Night blue, bright world, pixel art', Clean: 'Modern design, nothing extra' };
  const preset = name => el('button', {
    className: 'lk-preset', onclick: e => {
      const art = opt.props, me = e.currentTarget;
      Object.assign(opt, PRESETS[name]);
      apply();
      if (opt.props !== art) window.__art?.restyle();
      for (const b of me.parentElement.children) b.classList.toggle('on', b === me);
      refresh(true);
    },
  }, el('span', { className: 'lk-dots' }, ...[0, 3, 7, 8].map(i => { const d = el('i'); d.style.background = (THEMES[PRESETS[name].theme] ?? MODERN_COLORS)[i]; return d; })), el('b', { textContent: name }), el('small', { textContent: ABOUT[name] }));
  const presets = () => el('div', { className: 'lk-presets' }, ...Object.keys(PRESETS).map(preset));

  // Speech bubbles in the world, drawn with the colors in use. The game calls this with the speaker's text and an empty shape.
  window.__bubble = window.__sceneImages.guard(v => {
    const on = opt.design === 'Modern', t = colors(), num = h => parseInt(h.slice(1), 16), ink = on ? t[5] : '#e8ddc9';
    if (v.speech.style.color !== ink) v.speech.setColor(ink);
    const wide = v.speech.text.length > 150 ? 1.7 : 1; // a long speech gets a wider bubble, or it grows up behind the clock
    v.__wrap ??= v.speech.style.wordWrapWidth;
    if (v.__wrap && v.speech.style.wordWrapWidth !== v.__wrap * wide) v.speech.setWordWrapWidth(v.__wrap * wide, true);
    if (!on) return false;
    if (v.speech.style.fontFamily !== FONT) v.speech.setFontFamily(FONT);
    const g = v.speechBg, w = Math.max(v.speech.width + 20, 34), h = v.speech.height + 12, x = -w / 2, y = -7 - h, r = Math.min(11, h / 2);
    g.clear();
    g.fillStyle(0, .28).fillRoundedRect(x, y + 2.5, w, h, r);
    g.fillStyle(num(t[0]), .95).fillRoundedRect(x, y, w, h, r);
    g.lineStyle(1.5, num(t[7]), .6).strokeRoundedRect(x, y, w, h, r);
    g.fillStyle(num(t[0]), 1).fillTriangle(-6, -8.5, 6, -8.5, 0, 0);
    return true;
 });

  const css = el('style'), vignette = el('div', { className: 'fx lk-vignette' });

  function apply() {
    const t = colors(), light = t && isLight(t[0]);
    // The game's own panels use fixed dark colors, so each is pointed at the theme.
    const panels = ':is(.hud-log,.hud-right,.cal-hud,.quest-hud,.action-bar,.hotbar-slot,.player-hud,.party-hud,.hud-pill,.gear-hud button,.god-toolbar,.modal,.panel-dialog,.tooltip-panel,.roll-tooltip,.toast,.game-toast)';
    const hud = ':is(.hud-log,.hud-right-stack,.hud-bottom,.player-hud,.top-hud,.gear-hud)';
    css.textContent = `
${opt.text !== 100 ? `:root{--font-scale:${opt.text / 100}!important;--mm-zoom:${opt.text / 100}}` : ''}
.lk-presets{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0 14px}
.lk-preset{display:grid;gap:3px;justify-items:start;text-align:left;padding:10px;background:var(--panel2);color:var(--text);border:1px solid var(--border);border-radius:12px;cursor:pointer;font:inherit}
.lk-preset:hover,.lk-preset.on,.lk-preset:focus-visible{border-color:var(--accent)}
.lk-preset small{color:var(--text-dim);font-size:12px}
.lk-dots{display:flex}.lk-dots i{width:18px;height:18px;border-radius:50%;margin-right:-5px;border:1px solid #fff5}
${t ? `:root{${NAMES.map((n, i) => `--${n}:${t[i]}`).join(';')};color-scheme:${light ? 'light' : 'dark'}}
${panels}{background:color-mix(in srgb,var(--panel) ${opt.glass ? light ? 78 : 62 : 93}%,transparent)!important;${opt.glass ? 'backdrop-filter:blur(8px);' : ''}border-color:var(--border)!important;color:var(--text)}` : ''}
${!t && opt.glass ? `${panels}{background-color:#1e191399!important;backdrop-filter:blur(8px)}` : ''}
${light ? '.log-dialogue{color:#1f5a2c!important}.log-flavor,.log-story{color:#6b4a0c!important}.log-system{color:#8a3f00!important}.log-mechanic,.log-gm,.log-ooc{color:#23508a!important}:is(.player-hud,.hud-log,.cal-hud,.quest-hud,.top-hud),:is(.player-hud,.hud-log,.cal-hud,.quest-hud,.top-hud) *{text-shadow:none!important}input[type=checkbox]{background-color:#fff8}input[type=checkbox]:checked{background-color:var(--accent)}' : ''}
${opt.design === 'Modern' ? modern(light) : ''}
${opt.theme === 'My own' ? Object.entries({ dialogue: '#8fd08f', 'flavor,.log-story': '#e8d27f', system: '#ffb070', 'mechanic,.log-gm,.log-ooc': '#8fbfff' })
    .map(([k, c]) => `:root .hud-log :is(.log-${k}){color:${readable(c, t[0], 4.9)}!important}`).join('') : ''}
${FILTERS[opt.filter] ? `.game-canvas canvas:not(#lk-air){filter:${FILTERS[opt.filter]}}` : ''}
${MAPS[opt.mapStyle] ? `.minimap canvas,.map-canvas{filter:${MAPS[opt.mapStyle]}}` : ''}
${opt.hud < 100 ? `${hud}{opacity:${opt.hud / 100};transition:opacity .2s}${hud}:is(:hover,:focus-within){opacity:1}` : ''}
.lk-vignette{inset:0;z-index:5;display:${opt.vignette || opt.bars ? 'block' : 'none'};${opt.vignette ? 'background:radial-gradient(transparent 55%,#000a);' : ''}${opt.bars ? 'border:solid #000;border-width:7vh 0;box-sizing:border-box;' : ''}}
.game-canvas{isolation:isolate}
#lk-air{inset:0;z-index:6;width:100%;height:100%}`;
    document.head.append(css); // last, so it wins over the game's stylesheet
    air();
  }

  // Particles: a light canvas above the world and below the interface.
  // n: how many, c: colors, s: size range, v: drift in pixels a second
  const KINDS = {
    'Cherry petals': { n: 45, c: ['#ffc2d6', '#ffaccb', '#ffe3ec'], s: [4, 8], v: [18, 34], petal: true },
    Fireflies: { n: 40, c: ['#d8ff7a', '#fff09a'], s: [1.5, 3], v: [4, -4], glow: true },
    'Golden dust': { n: 70, c: ['#ffe6a8', '#fff6da'], s: [.8, 2], v: [6, -5] },
    'Autumn leaves': { n: 35, c: ['#d9772b', '#b5452a', '#e0a63a'], s: [5, 9], v: [22, 40], petal: true },
    Embers: { n: 50, c: ['#ff9a3c', '#ff5f2e'], s: [1, 2.6], v: [6, -38], glow: true },
    'Magic sparkles': { n: 45, c: ['#b9a2ff', '#8fe3ff', '#ffb8f4'], s: [1.5, 3.2], v: [3, -12], glow: true },
  };
  const canvas = el('canvas', { id: 'lk-air', className: 'fx' }), g = canvas.getContext('2d');
  const rnd = (a, b) => a + Math.random() * (b - a);
  let running = null;
  function air() {
    const k = KINDS[opt.particles];
    cancelAnimationFrame(running);
    canvas.hidden = !k;
    if (!k) return;
    const bits = Array.from({ length: k.n }, () => ({ x: Math.random(), y: Math.random(), s: rnd(...k.s), c: k.c[Math.floor(Math.random() * k.c.length)], p: rnd(0, 6.3), w: rnd(.6, 1.4) }));
    let last = 0;
    const step = now => {
      running = requestAnimationFrame(step);
      if (now - last < 33) return; // 30 frames a second is plenty
      const dt = Math.min(.1, (now - last) / 1000), W = innerWidth, H = innerHeight;
      last = now;
      if (!canvas.isConnected) return; // main menu
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      g.clearRect(0, 0, W, H);
      for (const b of bits) {
        b.p += dt * b.w;
        b.x = (b.x + (k.v[0] * b.w + Math.sin(b.p) * 14) * dt / W + 1) % 1;
        b.y = (b.y + k.v[1] * b.w * dt / H + 1) % 1;
        const x = b.x * W, y = b.y * H;
        g.globalAlpha = k.petal ? .85 : .35 + .6 * Math.abs(Math.sin(b.p * 1.3));
        g.fillStyle = b.c;
        g.beginPath();
        if (k.petal) g.ellipse(x, y, b.s, b.s * .55 * Math.abs(Math.cos(b.p)) + .6, b.p, 0, 7); else g.arc(x, y, b.s, 0, 7);
        g.fill();
        if (k.glow) { g.globalAlpha *= .22; g.beginPath(); g.arc(x, y, b.s * 4, 0, 7); g.fill(); }
      }
    };
    running = requestAnimationFrame(step);
  }

  // Shows the colors in use; changing one starts a theme of your own from them.
  const color = (key, label, i) => el('label', { className: 'mm-pick' }, label, el('input', {
    type: 'color', value: opt.theme === 'My own' ? opt[key] : (colors() ?? ['#16130f', , , , , , , '#e0a94e'])[i],
    oninput: e => {
      if (opt.theme !== 'My own') { const now = colors() ?? ['#16130f', , , , , , , '#e0a94e']; opt.myBack = now[0]; opt.myAccent = now[7]; opt.theme = 'My own'; }
      opt[key] = e.target.value;
      apply();
    },
    onchange: () => refresh(true),
  }));
  const slider = (key, label, min, max, live) => el('label', { className: 'mm-pick' }, label, el('input', { type: 'range', min, max, step: 5, value: opt[key], oninput: e => { opt[key] = Number(e.target.value); if (live) apply(); }, onchange: apply }));
  window.__looks = { presets };
  tab('Looks', () => [
    el('h3', { textContent: 'One click' }),
    presets(),
    el('h3', { textContent: 'Your own mix' }),
    pick(opt, 'design', 'Design', ['Modern', 'Original'], apply),
    pick(opt, 'theme', 'Colors', [...Object.keys(THEMES), 'My own'], () => { apply(); refresh(true); }),
    color('myBack', 'Background', 0),
    color('myAccent', 'Highlights', 7),
    pick(opt, 'filter', 'World', Object.keys(FILTERS), apply),
    pick(opt, 'mapStyle', 'Map', Object.keys(MAPS), apply),
    pick(opt, 'particles', 'In the air', ['Off', ...Object.keys(KINDS)], apply),
    check(opt, 'glass', 'See-through panels', apply),
    check(opt, 'vignette', 'Dark corners', apply),
    check(opt, 'bars', 'Movie bars', apply),
    slider('text', 'Text size', 80, 160), // applied on release: the slider itself grows too
    slider('hud', 'Interface', 20, 100, true),
    el('p', { className: 'mm-dim', textContent: 'A faded interface turns solid again when you point at it.' }),
  ]);
  apply();
  // Inside the game's own canvas box: above the world, below the interface.
  setInterval(() => { const box = document.querySelector('.game-canvas'); if (box && canvas.parentElement !== box) box.append(vignette, canvas); }, 1000);
})();
