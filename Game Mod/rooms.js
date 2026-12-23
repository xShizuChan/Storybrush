// Puts the furniture of every place where it belongs: beds and shelves along the walls, tables in the middle, stalls in rows, lamps in pairs.
// The game's story writer only gives each thing a spot, so without this a room looks like stickers on a page. F7 > Rooms turns it off and puts everything back.
(() => {
  const S = window.__sceneImages, M = window.__modMenu;

  // ---- What a thing is, judged by its name and height. The first line that fits counts. ----
  const re = words => new RegExp(`\\b(?:${words})(?:e?s)?\\b`, 'i');
  const KINDS = [ // the shape its picture gets
    ['bed', re('bed|bunk|cot|pallet|bedroll|futon|mattress|hammock|sleeping (?:mat|bag)')],
    ['flat', re('rug|carpet|mat|circle|sigil|rune|crack|stain|hatch|trap ?door|plate|grate|manhole|mosaic|drain|puddle|field patch')],
    ['pole', re('lamp ?post|lantern(?: post)?|street ?lamp|lamp|sign ?post|sign|pillar|column|post|pole|statue|torch|mooring|totem|obelisk|telescope|coat rack|scarecrow|candelabra|brazier|candle(?: stand| holder)?|flag|buoy|marker|spike|standing stone|barrow stone|crook|valve')],
    ['tree', re('tree|\\w*oak|pine|birch|willow|maple|palm|sapling|spruce|elm|cypress|yew|alder')],
    ['plant', re('\\w*fern|bush|shrub|flower|\\w*mushroom|reed(?: clump)?|grass|plant|crystal|cluster|coral|cactus|vine|weed|fungus|fungi|sheaf|shock|herb row')],
    ['round', re('fountain|well|barrel|cauldron|pot|urn|vase|turbine|wheel|millstone|cask|drum|bucket|basket|stump|tub|vat|globe|orb|campfire(?: ring)?|fire ?pit|boulder|pebble|gear|anvil')],
    ['shelf', re('\\w*shel(?:f|ve)|bookcase|cabinet|wardrobe|locker|cupboard|rack|closet|dresser|hutch|display case|loom|vault door')],
    ['stall', re('stall|awning|booth|kiosk|canopy|tent|pavilion')],
    ['table', re('table|desk|\\w*bench|altar|chair|stool|sofa|couch|throne|seat|pew')],
  ];
  const wild = /\b(?:oak|pine) (?:table|bench|desk|chair|barrel|shelf|cabinet|chest)|(?:herb|flower|garden|plant) ?(?:bed|pot|planter)/i;
  const kindOf = t => (wild.test(t.name) ? KINDS.slice(4) : KINDS).find(([, r]) => r.test(t.name))?.[0] ?? ((t.heightM ?? 1) <= .15 ? 'flat' : 'box');
  const ROLES = [ // where it goes
    ['stay', re('fence(?: section)?|barricade|hedge|wall|gate|railing|scarecrow|buoy|mooring|valve|rope|crop|ladder|stair\\w*|staircase(?: up| down)?|field patch|hitching post|(?:fallen |carved )?log|boulder|rock|bone pile|debris|rubble|girder|corpse|watermill wheel')],
    ['bed', KINDS[0][1]],
    ['altar', re('altar|throne|shrine')],
    ['rows', re('grave(?: marker)?|headstone|tombstone|sarcophagus|sarcophagi|tomb|pillar|column|standing stone|barrow stone|pew|prayer bench')],
    ['wall', re('\\w*shel(?:f|ve)|bookcase|cabinet|wardrobe|locker|cupboard|rack|closet|dresser|hutch|display case|hearth|fireplace|stove|oven|kiln|furnace|console|workbench|(?:alchemy|craft|tool|work|potion|carpenter\\W?s?) bench|engraver|loom|vat|sink|mirror|notice board|board|planter|vault door|machine')],
    ['counter', re('counter|desk|bar|podium|lectern|pulpit|reception')],
    ['middle', re('fountain|well|statue|monument|obelisk|turbine|circle|campfire(?: ring)?(?: with log seats)?|fire ?pit|bonfire|globe|telescope|millstone|lathe|orrery|engine|reactor|anvil')],
    ['stall', re('stall(?: awning)?|awning|booth|kiosk|cart|wagon')],
    ['tent', re('tent|pavilion')],
    ['seat', re('chair|stool|\\w*bench|sofa|couch|seat')],
    ['table', re('table|butcher block')],
    ['lamp', re('lamp ?post|lantern(?: post)?|lamp|brazier|candle(?: stand| holder)?|torch|candelabra')],
  ];
  const roleOf = ({ size: [a, b] = [1, 1], ...t }) => ROLES.find(([, r]) => r.test(t.name))?.[0] ?? (/tree|plant|flat/.test(kindOf(t)) ? 'stay' : a * b >= 4 ? 'middle' : a > 1 || (t.heightM ?? 1) > 1.4 ? 'wall' : 'pile');
  // Shelves and cabinets are drawn from the front, so they stand with their broad side to you.
  const turned = t => t.size[1] > t.size[0] && (t.heightM ?? 1) >= 1.2 && kindOf(t) !== 'bed';
  const sizeOf = t => turned(t) ? [t.size[1], t.size[0]] : [...t.size];

  // ---- Which spot belongs to which room ----
  const area = r => r.size[0] * r.size[1], has = (r, x, y) => x >= r.position[0] && y >= r.position[1] && x < r.position[0] + r.size[0] && y < r.position[1] + r.size[1];
  const key = (x, y) => `${x},${y}`;
  const roomAt = (rooms, x, y) => rooms.find(r => has(r, x, y)); // rooms: smallest first
  const IN = { n: [0, -1], s: [0, 1], e: [-1, 0], w: [1, 0] };

  /** Where everything in one place should stand. Changes nothing itself: gives back [{ e, pos, size, rot }]. */
  function arrange(w, r, rooms = [...w.regions].sort((a, b) => area(a) - area(b))) {
    const [X0, Y0] = r.position, X1 = X0 + r.size[0] - 1, Y1 = Y0 + r.size[1] - 1, indoors = !!r.wall, own = new Set(), solid = new Map(), keep = new Set(), doors = [];
    for (let x = X0; x <= X1; x++) for (let y = Y0; y <= Y1; y++) if (roomAt(rooms, x, y) === r && (indoors || r.shape !== 'organic' || Math.abs((x + .5 - X0) / (X1 - X0 + 1) * 2 - 1) ** 3 + Math.abs((y + .5 - Y0) / (Y1 - Y0 + 1) * 2 - 1) ** 3 <= .216)) own.add(key(x, y)); // parks and camps have wavy edges: only the middle surely belongs to them
    if (!own.size) return [];
    for (const o of rooms) for (const [x, y, side] of o.openings ?? []) { // doorways stay free, two steps deep on both sides
      const [dx, dy] = IN[side] ?? [0, 0];
      for (const n of [-2, -1, 0, 1]) keep.add(key(x + dx * n, y + dy * n));
      for (const n of [-1, 0]) if (own.has(key(x + dx * n, y + dy * n))) doors.push([x + dx * n, y + dy * n]);
    }
    const mine = [], cells = (x, y, [a, b]) => { const out = []; for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) out.push([x + i, y + j]); return out; };
    for (const e of w.entities) {
      if (e.type !== 'object' || !e.pos || e.dead) continue;
      const t = e.objectTemplate, [a, b] = e.size, home = roomAt(rooms, Math.floor(e.pos[0] + a / 2), Math.floor(e.pos[1] + b / 2));
      if (t?.door || !a || !b) { for (const c of cells(Math.floor(e.pos[0]) - (a ? 0 : 1), Math.floor(e.pos[1]) - (b ? 0 : 1), [a || 2, b || 2])) keep.add(key(...c)); continue; }
      const role = t?.name ? roleOf(t) : 'stay';
      const fixed = home !== r || !own.has(key(Math.floor(e.pos[0] + a / 2), Math.floor(e.pos[1] + b / 2))) || !t || role === 'stay' || e.scenery || e.portal || t.vehicle || t.sheet || e.attachment || e.knock || w.entities.some(o => o.attachment?.to === e.id);
      if (fixed) { if (e.portal) for (const c of cells(Math.floor(e.pos[0]) - 1, Math.floor(e.pos[1]) - 1, [a + 2, b + 2])) keep.add(key(...c)); if ((t?.heightM ?? 1) > .15) for (const c of cells(Math.floor(e.pos[0]), Math.floor(e.pos[1]), e.size)) solid.set(key(...c), e); }
      else mine.push({ e, t, role, size: sizeOf(t), flat: (t.heightM ?? 1) <= .15 });
    }
    if (!mine.length || !indoors && mine.length > 14) return []; // a camp or a market full of things was set up on purpose
    const out = [], left = new Set(mine), of = role => mine.filter(m => left.has(m) && m.role === role);
    const open = ([x, y]) => own.has(key(x, y)) && !solid.has(key(x, y));
    const joined = () => { // can you still walk from every doorway to every thing?
      const from = doors.find(open) ?? [...own].map(k => k.split(',').map(Number)).find(open);
      if (!from) return false;
      const seen = new Set([key(...from)]), todo = [from];
      while (todo.length) { const [x, y] = todo.pop(); for (const c of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (open(c) && !seen.has(key(...c))) { seen.add(key(...c)); todo.push(c); } }
      return doors.every(d => !open(d) || seen.has(key(...d))) && out.every(({ pos, size, flat }) => flat || cells(pos[0] - 1, pos[1] - 1, [size[0] + 2, size[1] + 2]).some(c => (c[0] >= pos[0] && c[0] < pos[0] + size[0] || c[1] >= pos[1] && c[1] < pos[1] + size[1]) && seen.has(key(...c)))); // beside it, not at a corner
    };
    /** Puts it on the first of these spots that works. */
    const put = (m, spots) => {
      for (const [x, y, size = m.size] of spots) {
        const all = cells(x, y, size);
        if (!all.every(c => own.has(key(...c)) && (m.flat || !solid.has(key(...c)) && !keep.has(key(...c))))) continue;
        if (!m.flat) for (const c of all) solid.set(key(...c), m.e);
        const now = { e: m.e, pos: [x, y], size: [...size], rot: size[0] === m.t.size[0] && size[1] === m.t.size[1] ? 0 : 1, flat: m.flat };
        out.push(now);
        if (m.flat || joined()) { left.delete(m); return now; }
        out.pop();
        for (const c of all) solid.delete(key(...c));
      }
    };
    const W = X1 - X0 + 1, H = Y1 - Y0 + 1, low = indoors && H > 3 ? Y0 + 1 : Y0, midX = X0 + W / 2; // the front wall hides the row behind it
    const near = (x, y, far = 40) => { const all = []; for (let d = 0; d <= far; d++) for (let i = -d; i <= d; i++) for (let j = -d; j <= d; j++) if (Math.max(Math.abs(i), Math.abs(j)) === d && y + j >= low) all.push([Math.round(x) + i, Math.round(y) + j]); return all; };
    const byName = list => [...list].sort((a, b) => list.filter(o => o.t === b.t).length - list.filter(o => o.t === a.t).length || b.size[0] - a.size[0] || a.t.name.localeCompare(b.t.name) || (a.e.id > b.e.id ? 1 : -1));

    /** A tidy line of things, centered, its top at row y. What doesn't fit stays for later. */
    const line = (list, y, { gap = 1, most = 3, snug = false, from = X0, to = X1 } = {}) => {
      const deep = Math.max(1, ...list.filter(m => left.has(m)).map(m => m.size[1])), free = x => cells(x, y - deep + 1, [1, deep]).every(c => own.has(key(...c)) && !solid.has(key(...c)) && !keep.has(key(...c)));
      const runs = [];
      for (let x = from; x <= to; x++) if (free(x)) { if (runs.at(-1)?.[1] === x - 1) runs.at(-1)[1] = x; else runs.push([x, x]); }
      runs.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
      for (const [a, b] of runs) {
        const fit = [];
        let used = 0;
        for (const m of byName(list.filter(m => left.has(m)))) if (used + m.size[0] + (fit.length ? gap : 0) <= b - a + 1) { used += m.size[0] + (fit.length ? gap : 0); fit.push(m); }
        if (!fit.length) continue;
        const gaps = fit.slice(1).map((m, i) => snug && m.t === fit[i].t && m.role === 'wall' && turned(m.t) ? 0 : gap);
        let total = fit.reduce((n, m) => n + m.size[0], 0) + gaps.reduce((n, g) => n + g, 0);
        while (gaps.some(g => g && g < most) && total + gaps.filter(g => g && g < most).length <= b - a - 1) { total += gaps.filter(g => g && g < most).length; gaps.forEach((g, i) => { if (g && g < most) gaps[i]++; }); }
        let x = a + Math.floor((b - a + 1 - total) / 2);
        fit.forEach((m, i) => { put(m, [[x, y - m.size[1] + 1], ...[1, -1, 2, -2, 3, -3].map(d => [x + d, y - m.size[1] + 1])]); x += m.size[0] + (gaps[i] ?? 0); });
      }
    };
    /** Even rows and columns inside a box. */
    const grid = (list, [x0, y0, x1, y1], space = 2, most) => {
      const n = list.length;
      if (!n) return;
      const a = Math.max(...list.map(m => m.size[0])), b = Math.max(...list.map(m => m.size[1])), wide = x1 - x0 + 1, high = y1 - y0 + 1;
      const fits = Math.max(1, Math.floor((wide + space) / (a + space))), cols = Math.min(n, fits, most ?? (n <= 5 ? n : Math.ceil(Math.sqrt(n * wide * (b + space) / Math.max(1, high * (a + space)))))), rows = Math.ceil(n / cols);
      const sx = cols > 1 ? Math.min(a + space + 2, Math.floor((wide - a) / (cols - 1))) : 0, sy = rows > 1 ? Math.max(b + 1, Math.min(b + space, Math.floor((high - b) / (rows - 1)))) : 0;
      const left0 = Math.round((x0 + x1 + 1 - (cols - 1) * sx - a) / 2), top0 = Math.round((y0 + y1 + 1 + (rows - 1) * sy - b) / 2);
      byName(list).forEach((m, i) => put(m, near(left0 + (i % cols) * sx, top0 - Math.floor(i / cols) * sy, 4)));
    };
    const beside = (o, m) => { // the four sides of something, left and right first
      const [x, y] = o.pos, [a, b] = o.size, [c, d] = m.size, my = y + Math.floor((b - d) / 2), mx = x + Math.floor((a - c) / 2);
      return c > 1 ? [[mx, y - d], [mx, y + b], [x - c, my], [x + a, my]] : [[x - c, my], [x + a, my], [mx, y - d], [mx, y + b], [mx + 1, y - d], [mx + 1, y + b]];
    };

    for (const m of mine.filter(m => m.flat)) { // on the floor: nobody bumps into it, so it takes the middle
      const same = mine.filter(o => o.flat), i = same.indexOf(m), [a, b] = m.size;
      put(m, near(midX - a / 2 + (i - (same.length - 1) / 2) * (a + 1), Y0 + H / 2 - b / 2));
    }

    if (indoors) {
      const altar = of('altar')[0];
      if (altar) put(altar, [[Math.round(midX - altar.size[0] / 2), Y1 - altar.size[1]], ...near(midX - altar.size[0] / 2, Y1 - altar.size[1], 4)]);
      const beds = of('bed'), wall = of('wall');
      if (beds.length) { // beds at the back, their heads to the wall; more than fit go in a second row or along the sides
        line(beds, Y1, { gap: 1, most: 2 });
        for (const x of [X0, X1]) for (let y = Y1 - 2; y >= low; y -= 3) for (const m of of('bed').slice(0, 1)) put(m, [[x === X0 ? X0 : X1 - m.size[0] + 1, y - m.size[1] + 1]]);
      }
      line(wall, Y1, { gap: beds.length ? 0 : 1, most: 2, snug: true });
      for (const m of of('wall')) { // the back wall is full: along the sides
        const sides = [];
        for (let y = Y1 - 1; y >= low; y--) for (const x of [X0, X1]) sides.push([x === X0 ? X0 : X1 - m.size[0] + 1, y - m.size[1] + 1]);
        put(m, sides);
      }
      let top = Y1 - 1; // the first row in front of what stands along the back wall
      while (top > low + 1 && out.some(o => !o.flat && o.pos[1] <= top && o.pos[1] + o.size[1] > top)) top--;
      const counters = of('counter');
      if (counters.length) line(counters, Math.max(low, H >= 6 ? Math.min(top, Y1 - 1) - 1 : top), { gap: 1, most: 3 }); // someone stands behind it
      const rows = of('rows');
      if (rows.length) grid(rows, [X0 + 1, low, X1 - 1, altar ? Y1 - 3 : Y1 - 1], altar ? 2 : 1, altar && 2);
      const middle = of('middle');
      grid(middle, [X0 + 1, low, X1 - 1, Math.max(low, top - 1)], 2);
      grid(of('table'), [X0 + 1, low, X1 - 1, Math.max(low, top - 1)], 2);
      grid(of('stall'), [X0 + 1, low, X1 - 1, Math.max(low, top - 1)], 2);
    } else {
      const middle = [...of('altar'), ...of('middle')], [ax, ay] = [X0 + (W > 6 ? 2 : 1), Y0 + (H > 6 ? 1 : 0)], [bx, by] = [X1 - (W > 6 ? 2 : 1), Y1 - (H > 6 ? 1 : 0)];
      const whole = own.size > area(r) * .6 && W * H < 700; // a square or a market, not a whole district with houses in it
      if (whole) {
        grid(middle, [ax, ay, bx, by], 4);
        const stalls = of('stall');
        const hub = out.find(o => middle.some(m => m.e === o.e)), hubL = hub && hub.pos[0] - 2, hubR = hub && hub.pos[0] + hub.size[0] + 1;
        if (hub) { const half = Math.ceil(stalls.length / 2); line(stalls.slice(0, half), by, { most: 3, from: hubR, to: bx }); line(stalls.slice(half), by, { most: 3, from: ax, to: hubL }); }
        for (const y of [by, ...(H >= 9 ? [Y0 + Math.floor(H / 2)] : []), ay + 1]) if (of('stall').length) line(of('stall').slice(0, stalls.length > 4 ? Math.ceil(stalls.length / 2) : 4), y, { gap: 1, most: 3, from: ax, to: bx });
        grid(of('rows'), [ax, ay, bx, by], 1);
        for (const m of of('tent')) put(m, middle.length ? out.filter(o => o.e === middle[0].e).flatMap(o => [[o.pos[0] - 4, o.pos[1] + 2], [o.pos[0] + o.size[0] + 2, o.pos[1] + 2], [o.pos[0] - 4, o.pos[1] - 2], [o.pos[0] + o.size[0] + 2, o.pos[1] - 2], [o.pos[0] - 1, o.pos[1] + 4]]) : near(midX, by));
        const lamps = of('lamp'), at = [[ax - 1, by], [bx + 1, by], [ax - 1, ay], [bx + 1, ay], [Math.round(midX), by], [Math.round(midX), ay]];
        lamps.forEach((m, i) => put(m, [at[i % at.length], ...near(...at[i % at.length], 3)]));
        const benches = of('seat').filter(m => m.size[0] > 1);
        benches.forEach((m, i) => { // around the fountain, or in a line along the back
          const [a, b] = m.size, spots = hub ? [[hub.pos[0] + Math.floor((hub.size[0] - a) / 2), hub.pos[1] + hub.size[1] + 1], [hub.pos[0] - a - 1, hub.pos[1]], [hub.pos[0] + hub.size[0] + 1, hub.pos[1]], [hub.pos[0] + Math.floor((hub.size[0] - a) / 2), hub.pos[1] - b - 1]] : [];
          put(m, [...spots.slice(i), ...near(midX - a / 2 + (i - (benches.length - 1) / 2) * 5, stalls.length ? ay : by, 6)]);
        });
        const tables = of('table'), deep = hub && Math.max(ay + 1, hub.pos[1] + hub.size[1] - 1), side = hub ? [[ax, ay, hubL - 2, deep], [hubR + 2, ay, bx, deep]] : [[ax, ay, bx, stalls.length ? by - 2 : by]];
        side.forEach((box, i) => grid(tables.filter((_, n) => n % side.length === i), box[2] - box[0] >= 1 ? box : [ax, ay, bx, by], 2));
      }
    }

    const tables = out.filter(o => /table|counter/.test(roleOf(o.e.objectTemplate)) || /desk/i.test(o.e.objectTemplate.name));
    for (const m of of('seat')) if (tables.length) { // seats go to the tables, each table its share
      const taken = o => out.filter(s => roleOf(s.e.objectTemplate) === 'seat' && beside(o, m).some(([x, y]) => x === s.pos[0] && y === s.pos[1])).length;
      put(m, [...tables].sort((a, b) => taken(a) - taken(b)).flatMap(o => beside(o, m)));
    }
    if (indoors) {
      for (const m of of('stall')) put(m, near(midX, Y0 + H / 2));
      const corners = [[X0, Y1], [X1, Y1], [X0, low], [X1, low], [X0, Math.round((low + Y1) / 2)], [X1, Math.round((low + Y1) / 2)]];
      for (const m of [...of('lamp')]) put(m, [...corners, ...corners.map(([x, y]) => [x, y - 1])]);
      const bench = of('seat');
      for (const m of bench) put(m, [...[X0, X1].flatMap(x => Array.from({ length: H }, (_, i) => [x === X0 ? X0 : X1 - m.size[0] + 1, Y1 - i])).filter(([, y]) => y >= low), ...near(midX, low)]);
      const far = c => Math.min(...doors.map(d => Math.hypot(d[0] - c[0], d[1] - c[1])), 99); // stacks stand in the corner farthest from the door
      const [cx, cy] = corners.slice(0, 4).sort((a, b) => far(b) - far(a))[0], in1 = cx === X0 ? 1 : -1, down = cy === Y1 ? -1 : 1;
      const heap = [];
      for (let d = 0; d < Math.max(W, H); d++) for (let i = 0; i <= d; i++) if (i < 2 || d - i < 2) heap.push([cx + in1 * i, cy + down * (d - i)]);
      for (const m of byName([...left])) put(m, [...heap, ...near(cx, cy)].filter(([, y]) => y >= low));
    } else {
      const front = []; // the spots along the front of houses, and next to their doors
      for (const o of rooms) if (o.wall) for (let x = o.position[0]; x < o.position[0] + o.size[0]; x++) { const y = o.position[1] - 1; if (own.has(key(x, y)) && !keep.has(key(x, y))) front.push([x, y]); }
      const porch = rooms.flatMap(o => o.wall ? (o.openings ?? []).flatMap(([x, y, side]) => side === 's' ? [[x - 2, y - 1], [x + 2, y - 1]] : side === 'n' ? [[x - 2, y + 1], [x + 2, y + 1]] : side === 'w' ? [[x - 1, y + 2]] : [[x + 1, y + 2]]) : []).filter(c => own.has(key(...c)));
      const by = (list, [x, y], far = 14) => [...list].map(c => [c, Math.hypot(c[0] - x, c[1] - y)]).filter(([, d]) => d <= far).sort((a, b) => a[1] - b[1]).map(([c]) => c);
      const stalls = out.filter(o => roleOf(o.e.objectTemplate) === 'stall');
      for (const m of byName([...left])) {
        const at = m.e.pos, friends = out.filter(o => left.size && !o.flat && roleOf(o.e.objectTemplate) === 'pile').flatMap(o => [[o.pos[0] + 1, o.pos[1]], [o.pos[0] - 1, o.pos[1]]]);
        if (m.role === 'lamp') put(m, by(porch, at));
        else if (m.role === 'pile') put(m, [...stalls.flatMap(o => [[o.pos[0] + o.size[0], o.pos[1]], [o.pos[0] - 1, o.pos[1]]]), ...by(friends, at, 8), ...by(front, at)]);
        else if (/seat|wall|table|counter/.test(m.role)) put(m, by(front, at));
      }
    }
    // Whatever is left keeps its place if that is still free, or takes the nearest free one.
    for (const m of [...left]) {
      const x = Math.floor(m.e.pos[0]), y = Math.floor(m.e.pos[1]);
      if (!put(m, [[x, y, m.e.size], ...near(x, y, 12)]) && !put(m, [...near(x, y, 60)])) return null; // no room for it: leave this place as it was
    }
    return out.filter(o => o.pos[0] !== o.e.pos[0] || o.pos[1] !== o.e.pos[1] || o.size[0] !== o.e.size[0] || o.size[1] !== o.e.size[1]);
  }

  // ---- How big a picture is drawn, and where: on its feet, in its own proportions, as tall as the thing is ----
  // part: the piece of the picture that isn't empty (left, top, right, bottom, 0 to 1). Gives back tiles, from the middle of the thing's spot, y down.
  const spin = id => { let h = 7; for (const c of String(id)) h = Math.imul(h, 31) + c.charCodeAt(0) >>> 0; return h; };
  function fit(e, part, iw, ih) {
    const t = e.objectTemplate ?? { name: e.name }, tall = t.heightM ?? 1, kind = kindOf(t), [fw, fh] = e.size, bw = Math.max(.05, part[2] - part[0]), bh = Math.max(.05, part[3] - part[1]), shape = bw * iw / (bh * ih);
    let w, h, x = 0, y = 0;
    if (kind === 'flat' || tall <= .15) { // on the ground: fills its spot
      w = Math.min(fw, fh * shape * 1.2); h = Math.min(fh, w / shape * 1.2);
    } else {
      const green = kind === 'tree' || kind === 'plant', high = kind === 'tree' ? Math.min(4.4, Math.max(2.2, tall * .85)) : kind === 'pole' ? Math.min(3.6, tall * .85 + .3) : Math.min(fh + .9, fh * .7 + tall * .8); // not higher than the wall behind it
      const wide = kind === 'tree' ? Math.max(2.4, fw * 1.5) : kind === 'plant' ? Math.max(fw, tall * .9) : fw * fh > 1 ? (e.rot ?? 0) % 2 && fw < fh ? fw * 1.5 : fw * 1.04 : Math.min(1.05, .5 + .5 * tall);
      w = Math.min(wide, high * shape * (green || tall > 1.2 ? 1 : 1.25)); h = w / shape;
      if (green) { const n = .86 + spin(e.id) % 29 / 100; w *= n; h *= n; } // no two trees are the same size
      y = fh / 2 - Math.max(.05, (fh - h) / 2) - h / 2;
    }
    const r = n => Math.round(n * 100) / 100;
    return { w: r(w / bw), h: r(h / bh), x: r(x - ((part[0] + part[2]) / 2 - .5) * w / bw), y: r(y - ((part[1] + part[3]) / 2 - .5) * h / bh), wide: w, high: h, mid: y, flip: (kind === 'tree' || kind === 'plant') && spin(e.id) % 2 === 1, low: kind === 'flat' || tall <= .15 };
  }

  window.__rooms = { kindOf, roleOf, sizeOf, turned, arrange, roomAt, area, fit };
  if (!M?.options) return; // the test only needs the part above

  const { el, check, options, refresh } = M, PX = 32, opt = options({ tidyRooms: true, details: true });
  const world = () => S.world?.player?.pos ? S.world : null, KEEP = 'storybrush-rooms';
  let notes = {};
  try { notes = JSON.parse(localStorage.getItem(KEEP)) ?? {}; } catch { }
  const save = () => { // the last few worlds are enough
    for (const k of Object.keys(notes).sort((a, b) => notes[b].at - notes[a].at).slice(12)) delete notes[k];
    S.put(KEEP, JSON.stringify(notes));
  };
  const noteOf = w => { const k = `${w.scenarioName}|${w.rngSeed}`; return notes[k] ??= { at: Date.now(), done: {}, was: {} }; };

  // People and things lying around go along with what they were on, and step aside for what comes to stand there.
  function clear(w, moves, rooms, changed) {
    const on = (p, [x, y], [a, b]) => p[0] >= x - .01 && p[1] >= y - .01 && p[0] < x + a && p[1] < y + b, others = w.entities.filter(e => e.type !== 'object' && e.pos && !e.attachment);
    const full = new Set();
    for (const e of w.entities) if (e.type === 'object' && e.pos && !e.dead && !e.objectTemplate?.door && (e.objectTemplate?.walkability ?? 0) === 0) for (let i = 0; i < e.size[0]; i++) for (let j = 0; j < e.size[1]; j++) full.add(key(Math.floor(e.pos[0]) + i, Math.floor(e.pos[1]) + j));
    for (const e of others) {
      const [a, b] = e.size ?? [1, 1], mid = [e.pos[0] + a / 2, e.pos[1] + b / 2], m = moves.find(m => on(mid, m.from, m.old)), here = mid.map(Math.floor);
      if (m && (m.t.forSleep || /seat|bed/.test(roleOf(m.t)))) { e.pos = [m.e.pos[0] + Math.min(m.e.size[0] - 1, e.pos[0] - m.from[0]), m.e.pos[1] + Math.min(m.e.size[1] - 1, e.pos[1] - m.from[1])]; continue; }
      if (!full.has(key(...here)) || !moves.some(m => on(mid, m.e.pos, m.e.size))) continue;
      const home = roomAt(rooms, ...here);
      find: for (let d = 1; d < 9; d++) for (let i = -d; i <= d; i++) for (let j = -d; j <= d; j++) if (Math.max(Math.abs(i), Math.abs(j)) === d && !full.has(key(here[0] + i, here[1] + j)) && roomAt(rooms, here[0] + i, here[1] + j) === home) { e.pos = [here[0] + i, here[1] + j]; break find; }
    }
    // Nobody may be shut in behind the furniture: everyone can still walk to a door, or out of an open place.
    for (const r of changed) {
      const [X, Y] = r.position, [W, H] = r.size, mine = (x, y) => roomAt(rooms, x, y) === r, free = (x, y) => mine(x, y) && !full.has(key(x, y)), todo = [];
      for (let x = X; x < X + W; x++) for (let y = Y; y < Y + H; y++) if (free(x, y) && (r.wall ? rooms.some(o => o.openings?.some(([a, b, side]) => { const [dx, dy] = IN[side] ?? [0, 0]; return a === x && b === y || a - dx === x && b - dy === y; })) : x === X || y === Y || x === X + W - 1 || y === Y + H - 1)) todo.push([x, y]);
      const out = new Map(todo.map(c => [key(...c), c]));
      while (todo.length) { const [x, y] = todo.pop(); for (const c of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (free(...c) && !out.has(key(...c))) { out.set(key(...c), c); todo.push(c); } }
      if (out.size) for (const e of others) {
        const [a, b] = e.size ?? [1, 1], x = Math.floor(e.pos[0] + a / 2), y = Math.floor(e.pos[1] + b / 2);
        if (free(x, y) && !out.has(key(x, y))) e.pos = [...[...out.values()].sort((p, q) => Math.hypot(p[0] - x, p[1] - y) - Math.hypot(q[0] - x, q[1] - y))[0]];
      }
    }
  }
  function tidyUp() {
    const w = world();
    if (!w || !opt.tidyRooms) return;
    const note = noteOf(w), all = new Map(w.entities.filter(e => e.type === 'object').map(e => [e.id, e]));
    const old = r => w.gameTimeSecs <= note.done[r.id][0] && note.done[r.id].some(id => { const e = all.get(id), was = note.was[id]; return e && was && e.pos[0] === was[0] && e.pos[1] === was[1] && (was[0] !== was[5] || was[1] !== was[6]); }); // an older save, from before it was tidied
    const todo = w.regions.filter(r => !note.done[r.id] || old(r));
    if (!todo.length) return;
    const rooms = [...w.regions].sort((a, b) => area(a) - area(b)), moves = [], changed = [];
    for (const r of todo) {
      let plan = null;
      try { plan = arrange(w, r, rooms); } catch (err) { console.warn('[rooms]', r.name, err); }
      note.done[r.id] = [w.gameTimeSecs, ...(plan ?? []).map(o => o.e.id)];
      if (plan?.length) changed.push(r);
      for (const { e, pos, size, rot } of plan ?? []) {
        moves.push({ e, t: e.objectTemplate, from: [...e.pos], old: [...e.size] });
        note.was[e.id] = [...e.pos, ...e.size, e.rot ?? 0, ...pos];
        e.pos = [...pos]; e.size = [...size]; e.rot = rot || undefined;
      }
    }
    if (moves.length) clear(w, moves, rooms, changed);
    note.at = Date.now();
    save();
    if (moves.length) wipe();
  }
  const wipe = () => { for (const d of decorated.values()) d.made.forEach(i => i?.destroy()); decorated.clear(); }; // drawn again right away
  function putBack() {
    const w = world();
    if (!w) return S.toast('Load a game first');
    const note = noteOf(w), moves = [];
    for (const e of w.entities) {
      const was = note.was[e.id];
      if (!was || e.pos[0] !== was[5] || e.pos[1] !== was[6]) continue; // moved since then: leave it
      moves.push({ e, t: e.objectTemplate, from: [...e.pos], old: [...e.size] });
      e.pos = was.slice(0, 2); e.size = was.slice(2, 4); e.rot = was[4] || undefined;
    }
    clear(w, moves, [...w.regions].sort((a, b) => area(a) - area(b)), []);
    opt.tidyRooms = false;
    note.done = {}; // the old spots stay noted, for saves from before this
    save(); wipe();
    S.toast(moves.length ? 'Everything is back where the story put it' : 'Nothing was moved here');
    refresh(true);
  }

  // ---- In the game's own view ----
  function place(s, n) {
    const e = n.entity, k = n.sprite.texture.key, [a, b] = e.size, r = e.rot ?? 0, f0 = n.fit;
    if (f0 && f0.pic === n.sprite && f0.k === k && f0.a === a && f0.b === b && f0.r === r) return f0;
    const src = s.textures.get(k).getSourceImage();
    if (!src?.width) return null;
    const f = n.fit = Object.assign(fit(e, s.artOpaqueBounds(k), src.width, src.height), { pic: n.sprite, k, a, b, r }); // a redrawn picture comes as a new sprite
    f.as = { type: 'object', objectTemplate: e.objectTemplate, rot: 0, size: [f.w - .5, f.h - .5], pos: e.pos }; // the game draws a thing half a tile bigger than its spot
    n.sprite.setDisplaySize(f.w * PX, f.h * PX).setPosition(f.x * PX, f.y * PX).setAngle(0).setFlipX(f.flip);
    for (const old of f0 ? ['outline', 'shadow', 'pointShadow'] : []) { n[old]?.destroy(); n[old] = null; }
    if (f0) s.ensureOutline(n);
    return f;
  }
  function hook(s) {
    const P = Object.getPrototypeOf(s);
    if (P.stands) return;
    P.stands = true;
    const { ensureOutline, syncObjShadow, hitsAtPointer } = P;
    const plain = f => { try { return f(); } catch (err) { console.warn('[rooms]', err); return null; } }; // a new version of the game: draw it the game's way
    P.ensureOutline = async function (n) {
      const f = n.sprite && n.entity.type === 'object' && plain(() => place(this, n)), e = n.entity;
      if (!f) return ensureOutline.call(this, n);
      let done;
      n.entity = { ...e, ...f.as }; // it reads the size right away and draws later
      try { done = ensureOutline.call(this, n); } finally { n.entity = e; }
      await done;
      if (n.outline && n.fit === f) n.outline.setPosition(f.x * PX, f.y * PX).setAngle(0).setFlipX(f.flip);
    };
    P.syncObjShadow = function (n, e, which, ...rest) {
      const f = n.sprite && plain(() => place(this, n));
      if (!f) return syncObjShadow.call(this, n, e, which, ...rest);
      syncObjShadow.call(this, n, f.as, which, ...rest);
      const d = n[which];
      if (d?.visible) d.setPosition(d.x + f.x * PX, d.y + f.y * PX);
    };
    P.hitsAtPointer = function (p) { // you click the picture, not just its spot on the ground
      const list = hitsAtPointer.call(this, p), at = this.cameras.main.getWorldPoint(p.x, p.y);
      for (const n of this.views.values()) {
        const f = n.fit;
        if (!f || f.low || !n.sprite?.active || !n.container.visible) continue;
        const dx = at.x / PX - n.container.x / PX, dy = at.y / PX - n.container.y / PX - f.mid;
        if (Math.abs(dx) > f.wide / 2 || Math.abs(dy) > f.high / 2) continue;
        const has = list.find(h => h.entity === n.entity);
        if (has) has.over = true; else list.push({ entity: n.entity, over: true, dist: Math.hypot(dx, dy) });
      }
      return list.sort((a, b) => b.over - a.over || (a.entity.type === 'object') - (b.entity.type === 'object') || !!a.entity.dead - !!b.entity.dead || a.dist - b.dist);
    };
  }
  let scene = null, frame = 0;
  function each() {
    const s = scene, w = S.world, me = w?.player;
    if (!me?.pos || !s.views) return;
    const [mx, my] = [me.pos[0] + .5, me.pos[1]], look = ++frame % 6 === 0;
    for (const n of s.views.values()) {
      if (!n.sprite || !n.container.visible || n.entity.type !== 'object') continue;
      const f = place(s, n);
      if (!look || !f) continue;
      // Standing behind something tall: it turns see-through, so you never lose sight of yourself.
      const e = n.entity, foot = e.pos[1], hides = !f.low && f.high > e.size[1] + .5 && my >= foot + e.size[1] - .5 && my < foot + f.high - .3 && Math.abs(mx - e.pos[0] - e.size[0] / 2) < f.wide / 2 + .2;
      if (hides !== !!n.thin) { n.thin = hides; n.sprite.setAlpha(hides ? .4 : 1); n.outline?.setVisible(!hides); }
    }
    if (look) decorate(s, w);
  }

  // ---- Small things that make a place look lived in. Only drawn: they aren't in your save, and nobody can bump into them ----
  const PIC = name => new URL(`forge-floors/decor-${name}.webp`, document.baseURI).href;
  const WALLS = { bed: ['painting-land', 'painting-still', 'mirror', 'shelf-books', 'painting-ship'], kitchen: ['pans', 'herbs', 'shelf-jars'], work: ['tools', 'notes', 'shelf-jars', 'tools'], study: ['map', 'shelf-books', 'notes', 'painting-land'], holy: ['banner-red', 'tapestry', 'banner-blue'],
    guard: ['shield', 'banner-red', 'notes', 'map'], store: ['shelf-jars', 'cobweb', 'tools'], ruin: ['cobweb', 'ivy', 'ivy'], machine: ['pipes', 'vent', 'pipes', 'notes'], home: ['painting-land', 'tapestry', 'painting-ship', 'shelf-books', 'painting-still', 'clock'], sick: ['shelf-jars', 'herbs', 'notes', 'mirror'] };
  const THEMES = [['ruin', 'ruin|courtyard|crypt|barrow|undercroft|tomb|cell|dungeon|prison|sewer|tunnel|cave|slag|warren'], ['holy', 'chapel|church|temple|shrine|nave|vestry|cathedral|altar'], ['kitchen', 'kitchen|pantry|cook|butcher|bakery|galley'], ['sick', 'clinic|ward|infirm|hospital|apothecar|herb|potion|alchem'],
    ['machine', 'turbine|control|pump|engine|containment|reactor|lab|bay|gear'], ['work', 'forge|work|mill|weav|tool|crib|smith|loom|assembly|garage|craft'], ['guard', 'guard|watch|barrack|armou?r|keep|fort|vault|gate'], ['study', 'study|librar|archive|office|record|reading|school|class|ledger|chart|telescope|rectory|clerk|teller|hall of'],
    ['store', 'store|stock|granary|barn|byre|cellar|closet|loft|lockup|attic|shed'], ['bed', 'bed|bunk|sleep|dorm|guest|chamber|quarters|room']].map(([k, words]) => [k, new RegExp(words, 'i')]);
  const BIG = { 'banner-red': [.72, 1.15], 'banner-blue': [.72, 1.15], tapestry: [1.5, .95], cobweb: [.8, .75], ivy: [1.1, 1], lamp: [.42, .7], torch: [.36, .75], mirror: [.5, .75], clock: [.45, .7], window: [.8, .75] }, shapeOf = name => BIG[name] ?? [1.1, .72];
  const themeOf = (r, inside) => inside.some(e => e.objectTemplate?.forSleep) && !/cell|crypt/i.test(r.name) ? 'bed' : THEMES.find(([, x]) => x.test(r.name))?.[0] ?? 'home';
  /** The small things for one place: [{ pic, on: 'floor' | 'wall' | 'up', x, y, w, h, flip }] in tiles, y up. */
  function details(w, r, rooms, groundAt = () => r.ground ?? '') {
    const out = [], [X0, Y0] = r.position, X1 = X0 + r.size[0] - 1, Y1 = Y0 + r.size[1] - 1;
    let n = spin(r.id);
    const roll = most => { n = Math.imul(n ^ n >>> 15, 2246822507) + 1013904223 >>> 0; return n % most; };
    const mine = (x, y) => roomAt(rooms, x, y) === r, busy = new Map(), inside = [], ways = new Set();
    for (const e of w.entities) if (e.type === 'object' && e.pos && !e.dead && e.pos[0] + e.size[0] >= X0 - 1 && e.pos[0] <= X1 + 1 && e.pos[1] + e.size[1] >= Y0 - 1 && e.pos[1] <= Y1 + 1) { inside.push(e); for (let i = 0; i < Math.max(1, e.size[0]); i++) for (let j = 0; j < Math.max(1, e.size[1]); j++) busy.set(key(Math.floor(e.pos[0]) + i, Math.floor(e.pos[1]) + j), e); }
    for (const o of rooms) for (const [x, y, side] of o.openings ?? []) for (const k of [-1, 0, 1]) { const [dx, dy] = IN[side] ?? [0, 0]; ways.add(key(x + dx * k, y + dy * k)); }
    const free = (x, y) => mine(x, y) && !busy.has(key(x, y)) && !ways.has(key(x, y));
    if (r.wall) {
      const rough = /dirt|grass|sand|mud/.test(r.ground ?? ''), kind = themeOf(r, inside.filter(e => mine(Math.floor(e.pos[0]), Math.floor(e.pos[1])))), theme = rough && kind === 'home' ? 'store' : kind, pics = theme === 'home' && r.wall === 'steel' ? WALLS.machine : WALLS[theme], first = roll(pics.length);
      const spots = []; // pieces of the back wall you can see
      for (let x = X0; x <= X1; x++) { const e = busy.get(key(x, Y1)); if (mine(x, Y1) && !mine(x, Y1 + 1) && !ways.has(key(x, Y1)) && !(e && !e.objectTemplate?.door && (e.objectTemplate?.heightM ?? 1) > .75 && !e.objectTemplate?.forSleep)) spots.push(x); }
      const runs = [];
      for (const x of spots) if (runs.at(-1)?.at(-1) === x - 1) runs.at(-1).push(x); else runs.push([x]);
      let i = 0;
      for (const run of runs) {
        const many = Math.max(1, Math.floor(run.length / 2.7));
        for (let k = 0; k < many; k++) {
          const light = many > 1 && k % 3 === 1 || run.length === 1, pic = light ? theme === 'ruin' || theme === 'holy' || r.wall === 'stone' ? 'torch' : 'lamp' : pics[(first + i++) % pics.length], [a, b] = shapeOf(pic), x = run[0] + run.length * (k + .5) / many;
          if (a <= run.length + .3) out.push({ pic, on: 'wall', x, y: Y1 + 1.92 - b / 2, w: a, h: b, light });
        }
      }
      const W = r.size[0], H = r.size[1], cx = X0 + W / 2, cy = Y0 + H / 2 + .3;
      if (theme === 'ruin' || rough) for (let k = 0; k < W * H / (theme === 'ruin' ? 14 : 22); k++) { const x = X0 + roll(W), y = Y0 + 1 + roll(Math.max(1, H - 1)); if (free(x, y)) out.push({ pic: rough && theme !== 'ruin' ? 'straw' : ['moss', 'pebbles', 'planks'][roll(3)], on: 'floor', x: x + .5, y: y + .5, w: 1.2, h: 1, flip: roll(2) }); }
      else if (W >= 4 && H >= 4 && !/kitchen|store|machine/.test(theme)) { // a rug under the tables, or in the middle
        const low = inside.filter(e => /table|counter|seat/.test(roleOf(e.objectTemplate ?? { name: '', size: [1, 1] })) && mine(Math.floor(e.pos[0]), Math.floor(e.pos[1])));
        const box = low.length ? [Math.min(...low.map(e => e.pos[0])), Math.min(...low.map(e => e.pos[1])), Math.max(...low.map(e => e.pos[0] + e.size[0])), Math.max(...low.map(e => e.pos[1] + e.size[1]))] : null, near = box && box[2] - box[0] < W - 1.5 && box[3] - box[1] < H - 1.5;
        const a = Math.min(6.6, W - 1.2, near ? box[2] - box[0] + 2 : Math.max(2.4, W * .5)), b = Math.min(a * .8, H - 1.6, near ? Math.max(box[3] - box[1] + 1.8, a * .5) : a * .66), pic = theme === 'work' ? 'rug-straw' : theme === 'bed' && a < 4 && roll(3) === 0 ? 'rug-fur' : a / b < 1.3 && a < 4 ? 'rug-round' : ['rug-red', 'rug-blue', 'rug-green'][roll(3)];
        const x = near ? (box[0] + box[2]) / 2 : cx, y = near ? (box[1] + box[3]) / 2 : cy, fits = [-1, 0, 1].every(i => [-1, 0, 1].every(j => mine(Math.floor(x + i * a * .45), Math.floor(y + j * b * .45)))); // not through a wall into the next room
        if (fits && !inside.some(e => (e.objectTemplate?.heightM ?? 1) <= .15 && !e.objectTemplate?.door)) out.push({ pic, on: 'floor', x, y, w: a, h: b });
      }
      if (theme === 'work' || theme === 'study') { const x = X0 + 1 + roll(Math.max(1, W - 2)), y = Y0 + 1 + roll(Math.max(1, H - 2)); if (free(x, y)) out.push({ pic: theme === 'work' ? 'straw' : 'papers', on: 'floor', x: x + .5, y: y + .5, w: .9, h: .8 }); }
      const corner = { ruin: ['rock-2', 'mushrooms'], machine: ['bucket'], kitchen: ['basket', 'bucket'], store: ['basket', 'bucket'], work: ['bucket', 'books'], study: ['books', 'plant-palm', 'books'], holy: ['vase', 'plant-flowers'], guard: ['bucket', 'basket'] }[theme] ?? ['plant-pot', 'plant-palm', 'vase', 'plant-flowers', 'basket'];
      let c = roll(corner.length), left = W * H > 40 ? 2 : 1; // one or two, or every room has the same four pots
      const corners = [[X0, Y1], [X1, Y1], [X0, Y0 + 1], [X1, Y0 + 1]];
      if (roll(2)) corners.reverse();
      for (const [x, y] of corners) if (left && H > 3 && free(x, y) && roll(4)) { left--; const pic = corner[c++ % corner.length], tall = { 'plant-palm': 1.7, 'plant-pot': 1.25, vase: 1.05 }[pic] ?? .75; out.push({ pic, on: 'up', x: x + .5 + (x === X0 ? -.08 : .08), y: y + .15, h: tall, flip: x === X1 }); }
      return out;
    }
    // Outside: grass and flowers where something grows, a few leaves and stones where it's paved.
    const cells = r.size[0] * r.size[1], tries = Math.min(420, cells / 3.2);
    for (let k = 0; k < tries; k++) {
      const x = X0 + roll(r.size[0]), y = Y0 + roll(r.size[1]);
      if (!free(x, y)) continue;
      const g = groundAt(x, y);
      if (!g) continue;
      const soft = /grass|undergrowth|organic|dirt|mud/.test(g), wall = roomAt(rooms, x, y + 1)?.wall, spot = { x: x + .5 + (roll(60) - 30) / 100, y: y + .1 + roll(50) / 100, flip: roll(2) }, dice = roll(20);
      if (soft && wall && dice < 9) out.push({ ...spot, y: y + .35, pic: ['bush-1', 'bush-2', 'flowers-1', 'flowers-2'][roll(4)], on: 'up', h: .8 });
      else if (soft && dice < 9) out.push({ ...spot, pic: ['grass-1', 'grass-2'][roll(2)], on: 'up', h: .5 + roll(30) / 100 });
      else if (soft && dice < 12) out.push({ ...spot, pic: ['flowers-1', 'flowers-2', 'flowers-3'][roll(3)], on: 'up', h: .62 });
      else if (soft && dice < 13) out.push({ ...spot, pic: ['rock-1', 'rock-2', 'mushrooms'][roll(3)], on: 'up', h: .45 });
      else if (soft ? dice === 14 : dice === 14 && roll(2)) out.push({ ...spot, pic: ['leaves', 'pebbles'][roll(2)], on: 'floor', w: .95, h: .8 });
    }
    return out;
  }
  window.__rooms.details = details;

  const decorated = new Map(); // region id: { at, list, made }
  const got = new Map(); // picture name: ready or on its way
  function picture(s, name) {
    const k = `decor-${name}`;
    if (s.textures.exists(k)) return k;
    if (!got.has(name)) { const img = new Image(); got.set(name, img); img.onload = () => s.textures.exists(k) || s.textures.addImage(k, img); img.src = PIC(name); }
    return null;
  }
  const ground = new Map();
  function floorAt(s, x, y) { // the floor's name there, or nothing on a road or in water
    let top = '', deep = -1;
    for (const t of s.groundTiles.values()) if (t.node.depth > deep && x >= t.cell[0] && y >= t.cell[1] && x < t.cell[0] + t.size[0] && y < t.cell[1] + t.size[1]) { top = t.texKey; deep = t.node.depth; }
    const px = (x + .5) * PX, py = s.sy(y + .5);
    for (const t of s.terrainLayer?.tiles.values() ?? []) {
      const b = t.img.getBounds();
      if (px < b.x || py < b.y || px >= b.right || py >= b.bottom) continue;
      let d = ground.get(t.texKey);
      if (!d) { const c = el('canvas', { width: 96, height: 96 }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(t.img.texture.getSourceImage(), 0, 0, 96, 96); ground.set(t.texKey, d = g.getImageData(0, 0, 96, 96).data); if (ground.size > 60) ground.delete(ground.keys().next().value); }
      if (d[((py - b.y) / b.height * 96 | 0) * 96 * 4 + ((px - b.x) / b.width * 96 | 0) * 4 + 3] > 20) return '';
    }
    return top;
  }
  function decorate(s, w) {
    const v = s.cameras.main.worldView, box = [v.x / PX - 8, v.right / PX + 8, s.sy(v.bottom / PX) / PX - 8, s.sy(v.y / PX) / PX + 8];
    let rooms;
    for (const r of w.regions) {
      const [x, y] = r.position, near = opt.details && x < box[1] && y < box[3] && x + r.size[0] > box[0] && y + r.size[1] > box[2], d = decorated.get(r.id);
      if (!near) { if (d) { d.made.forEach(i => i?.destroy()); decorated.delete(r.id); } continue; }
      const stamp = `${w.regionsRev}|${s.groundTiles.size}`;
      if (d && d.stamp === stamp && d.s === s) { if (d.left) paint(s, d); continue; }
      d?.made.forEach(i => i?.destroy());
      rooms ??= [...w.regions].sort((a, b) => area(a) - area(b));
      let list = [];
      try { list = details(w, r, rooms, (x, y) => floorAt(s, x, y)); } catch (err) { console.warn('[rooms]', r.name, err); }
      const now = { s, stamp, list, made: [], left: true };
      decorated.set(r.id, now);
      paint(s, now);
    }
  }
  function paint(s, d) {
    d.left = false;
    d.list.forEach((o, i) => {
      if (d.made[i]) return;
      const k = picture(s, o.pic);
      if (!k) { d.left = true; return; }
      const img = s.textures.get(k).getSourceImage(), w = o.w ?? o.h * img.width / img.height, y = o.on === 'up' ? o.y + o.h / 2 : o.y;
      const im = d.made[i] = s.add.image(o.x * PX, s.sy(y), k).setDisplaySize(w * PX, o.h * PX).setFlipX(!!o.flip);
      o.wide = w; o.img = img;
      im.setDepth(o.on === 'floor' ? 9.9 : o.on === 'wall' ? s.depthForY(Math.round(o.y - .5)) + .006 : s.depthForY(Math.floor(o.y)) + .002);
      const like = [...s.views.values()].find(n => n.sprite)?.sprite.pipeline;
      if (like && s.lit) im.setPipeline(like);
    });
  }
  window.__rooms.around = () => [...decorated.values()].flatMap(d => d.list.filter(o => o.img)); // for first person

  setInterval(() => {
    const s = window.__vivScene;
    if (s !== scene && s?.views) { scene = s; decorated.clear(); ground.clear(); hook(s); s.events.on('postupdate', each); }
    tidyUp();
  }, 700);
  window.__rooms.ui = () => [
    el('h3', { textContent: 'Rooms and places' }),
    check(opt, 'tidyRooms', 'Arrange furniture: beds and shelves to the wall, tables in the middle, stalls in rows'),
    check(opt, 'details', 'Rugs, wall pictures, plants and other small details'),
    el('div', { className: 'mm-row' }, el('button', { className: 'small', textContent: 'Put everything back', title: 'Where the story first placed it. Turns arranging off.', onclick: putBack })),
  ];
})();
