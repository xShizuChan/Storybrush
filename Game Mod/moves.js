// Movement for characters: the game only has walking, so this adds breathing, attack lunges, flinching, casting, dancing and more.
// It moves, turns and stretches the sprite that's already there, so it works with every sprite and draws nothing new.
// The installer calls __charMove after the game has placed a character (every frame), and __charAct when someone does something.
(() => {
  const { options } = window.__modMenu;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const opt = options({ breathe: !calm, actions: !calm });
  const TURN = Math.PI * 2, wave = p => Math.sin(p * Math.PI); // 0 -> 1 -> 0
  // How far into its target someone is at each point of a strike: wind up, hit, step back.
  const strike = p => p < .3 ? -.3 * wave(p / .6) : p < .45 ? -.3 + 1.3 * (p - .3) / .15 : 1 - (p - .45) / .55;

  // Each move: how long (ms), and the pose at p (0..1). x, y: tiles. tilt: degrees, forward is plus. sx, sy: stretch.
  // turn: directions to rotate by, eighths of a circle. step: a leg forward. to: x and y follow the line to the target.
  const MOVES = {
    attack: { ms: 420, to: true, pose: p => ({ x: .42 * strike(p), tilt: 11 * strike(p), step: p > .25 && p < .8 }) },
    shoot: { ms: 380, to: true, pose: p => ({ x: -.13 * wave(Math.min(1, p * 1.2)), tilt: -7 * wave(p) }) },
    cast: { ms: 800, pose: p => ({ y: -.13 * wave(p), sx: 1 - .05 * wave(p), sy: 1 + .09 * wave(p) }) },
    hurt: { ms: 320, pose: p => ({ x: .1 * Math.sin(p * TURN * 2.5) * (1 - p), sy: 1 - .06 * wave(p), sx: 1 + .04 * wave(p) }) },
    jump: { ms: 550, pose: p => p < .18 ? { sy: 1 - .12 * wave(p / .36), sx: 1 + .07 * wave(p / .36) } : { y: -.55 * wave((p - .18) / .82), sy: 1.03 } },
    cheer: { ms: 1100, pose: p => ({ y: -.26 * Math.abs(Math.sin(p * TURN * 1.5)) }) },
    bow: { ms: 1000, pose: p => ({ sy: 1 - .17 * wave(p), sx: 1 + .03 * wave(p), tilt: 7 * wave(p) }) },
    dance: { ms: 3200, pose: p => ({ turn: Math.floor(p * 16) % 8, y: -.11 * Math.abs(Math.sin(p * TURN * 4)), x: .1 * Math.sin(p * TURN * 2), tilt: 5 * Math.sin(p * TURN * 4) }) },
    work: { ms: 900, pose: p => ({ tilt: 6 * strike(p), sy: 1 - .04 * Math.max(0, strike(p)) }) },
    nod: { ms: 420, pose: p => ({ y: -.035 * wave(p) }) },
  };

  // What the game says someone is doing -> a move. The first match counts. Needs a target: only then it's aimed at something.
  const any = words => new RegExp(`\\b(?:${words})\\b`, 'i');
  const SHOOT = any('shoots?|shooting|fires|firing|fired|arrows?|bullets?|throws?|throwing|hurls?|hurling|flings?|tosses|lobs?');
  const CAST = any('casts?|casting|spells?|conjur\\w+|summon\\w*|channel(?:s|ing)?|chant(?:s|ing)?|incantation|enchant\\w*|bless(?:es|ing)?|pray(?:s|ing)?|heals|healing|magic|beam|orb');
  const ATTACK = any('attacks?|attacking|strikes?|striking|slash(?:es|ing)?|stab(?:s|bing)?|punch(?:es|ing)?|kicks?|kicking|swings?|swinging|bit(?:es?|ing)|claws?|clawing|lunges?|lunging|smash(?:es|ing)?|bash(?:es|ing)?|slams?|slamming|thrusts?|thrusting|hacks?|cleaves?|clubs?|slaps?|slapping|headbutts?|pounces?|tackles?|mauls?|parr(?:y|ies)|jabs?');
  const FREE = [['dance', any('danc(?:e|es|ing)|twirls?|twirling|waltz\\w*|jigs?')], ['cheer', any('cheers?|cheering|celebrat\\w+|claps?|clapping|applaud\\w*|laugh(?:s|ing)?')],
    ['jump', any('jumps?|jumping|leaps?|leaping|hops?|hopping|startled')], ['bow', any('bows|bowing|curts(?:y|ies|eys)|kneels?|kneeling|nods?')],
    ['work', any('hammer(?:s|ing)?|chops?|chopping|min(?:es|ing)|dig(?:s|ging)?|forg(?:es|ing)|saw(?:s|ing)|sweeps?|sweeping|scrub\\w*|knead\\w*|harvest\\w*|craft(?:s|ing)|repair(?:s|ing)|train(?:s|ing)')]];
  function moveFor(text, aimed) {
    if (CAST.test(text)) return 'cast';
    if (aimed && SHOOT.test(text)) return 'shoot';
    if (aimed && ATTACK.test(text)) return 'attack';
    return FREE.find(([, re]) => re.test(text))?.[0] ?? null;
  }
  const LASTING = new Set(['dance', 'work']); // goes on for as long as they keep doing it

  const doing = new WeakMap(); // character -> { move, at, to, hp }
  const state = e => { let s = doing.get(e); if (!s) doing.set(e, s = { hp: e.hp, off: Math.random() }); return s; };
  function play(e, move, to) {
    const s = state(e);
    s.move = move; s.at = performance.now(); s.to = to;
  }
  window.__charAct = (w, e, did) => {
    try {
      if (!opt.actions || !did) return;
      const name = String(did.target ?? '').toLowerCase(), aim = name && w.entities.find(x => x !== e && x.pos && (x.id === did.target || x.name?.toLowerCase() === name));
      const move = moveFor(`${did.description ?? ''} ${did.vfx ?? ''}`.replace(/_/g, ' '), !!aim);
      if (move) play(e, move, aim || undefined);
    } catch (err) { console.warn('[moves]', err); } // a mod bug must never stop the game
  };

  const center = e => [e.pos[0] + (e.size?.[0] ?? 1) / 2, e.pos[1] + (e.size?.[1] ?? 1) / 2];
  const rowOf = (x, y) => (Math.round(Math.atan2(-x, y) / (Math.PI / 4)) + 8) % 8; // the sheet's rows: south, then clockwise
  const base = new WeakMap(); // sprite -> its own size
  let clock = 0, last = 0;
  window.__charMove = (view, e, scene) => {
    const m = view.charSprite;
    if (!m || e.type === 'object') return;
    try {
      const now = performance.now();
      if (!scene.world.paused) clock += Math.min(now - last, 100);
      last = now;
      if (!base.has(m)) base.set(m, [m.scaleX, m.scaleY]);
      const [sx, sy] = base.get(m), s = state(e);
      if (e.dead) { m.setScale(sx, sy); s.move = null; s.hp = e.hp; return; }
      if (opt.actions && e.hp <= s.hp - 1) play(e, 'hurt');
      s.hp = e.hp;
      const busy = e.activity && !e.activity.asleep && (!s.busy || s.busy.of !== e.activity) ? (s.busy = { of: e.activity, move: moveFor(e.activity.summary ?? '', false) }).move : s.busy?.of === e.activity && e.activity ? s.busy.move : null;
      const talks = e.speech && e.speech.until > scene.world.activeRealSecs;
      let pose = {}, to = null, line = false;
      if (s.move) {
        const { ms, to: aimed, pose: at } = MOVES[s.move], p = (now - s.at) / ms;
        if (p >= 1) s.move = null; else { pose = at(p); line = aimed; to = aimed ? s.to : null; }
      } else if (opt.actions && !e.moving && !scene.world.paused) {
        const go = LASTING.has(busy) ? busy : talks ? 'nod' : null;
        if (go) pose = MOVES[go].pose((clock / MOVES[go].ms + s.off) % 1);
      }
      let { x = 0, y = 0, tilt = 0, sx: wide = 1, sy: tall = 1, turn, step } = pose;
      if (opt.breathe && !e.moving && !s.move) { const b = Math.sin(TURN * (clock / (e.activity?.asleep ? 4200 : 2700) + s.off)); tall *= 1 + .017 * b; wide *= 1 - .007 * b; }
      const tile = Math.abs(scene.sx(1) - scene.sx(0));
      let row = Math.floor(Number(m.frame.name) / 8);
      let side = [5, 6, 7].includes(row) ? 1 : [1, 2, 3].includes(row) ? -1 : 0; // which way "forward" leans on screen
      if (line) { // toward the target, or straight ahead without one
        const a = center(e), b = to?.pos ? center(to) : null; // on screen y goes down, in the world it goes up
        const dx = b ? b[0] - a[0] : -Math.sin(row * Math.PI / 4), dy = b ? a[1] - b[1] : Math.cos(row * Math.PI / 4);
        const d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
        row = rowOf(ux, uy); side = ux;
        y = x * uy; x *= ux;
        if (!e.moving) m.setFrame(row * 8 + (step ? 2 : 0));
      } else if (turn != null && !e.moving) m.setFrame((row + turn) % 8 * 8);
      m.setScale(sx * wide, sy * tall);
      m.x += x * tile; m.y += y * tile;
      m.angle += tilt * (turn == null ? side : 1);
    } catch (err) { if (!window.__movesFailed) { window.__movesFailed = true; console.warn('[moves]', err); } }
  };
  window.__moves = { MOVES, moveFor, play, rowOf, opt };
})();
