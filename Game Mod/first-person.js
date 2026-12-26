// First person: the place you're standing in, seen through your own eyes.
// The game already has it all in memory (walls, floors, sprites, doors, lamps), so this only draws it again in 3D, on a canvas over the game's own.
// Walking, clicking and everything else stays the game's. If anything goes wrong here, you're back in the normal view.
(() => {
  const { el, check, options, tab, toggle: menu, keyOf } = window.__modMenu, S = window.__sceneImages, { toast } = S;
  const opt = options({ fov: 60, turn: true, names: true, told: false });
  const PX = 32, TOP = 2.625, EYE = 1.55, THICK = .1, WHITE = [1, 1, 1], RAD = Math.PI / 180; // a tile is 32 pixels in the game, and a meter here
  const mod = (a, n) => (a % n + n) % n, mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
  const middle = e => [e.pos[0] + e.size[0] / 2, e.pos[1] + e.size[1] / 2];

  // A sheet has a row for each way someone can face: toward you, then turning clockwise. Both angles are the game's: 0 is east, 90 is north.
  const row = (facing, view) => mod(Math.round((180 - facing + view) / 45), 8);

  // The walls of every building, one tile long each, and the gaps for its doorways. A gap closed by the wall of the next room is a wall.
  function edges(regions) {
    const walls = new Map(), gaps = new Map();
    for (const r of regions) {
      if (!r.wall) continue;
      const [x, y] = r.position, [w, h] = r.size, open = new Set((r.openings ?? []).map(String));
      const put = (cx, cy, side, ex, ey, v) => (open.has(`${cx},${cy},${side}`) ? gaps : walls).set(`${ex},${ey},${v}`, { x: ex, y: ey, v, r });
      for (let i = 0; i < w; i++) { put(x + i, y + h - 1, 'n', x + i, y + h, 0); put(x + i, y, 's', x + i, y, 0); }
      for (let i = 0; i < h; i++) { put(x, y + i, 'w', x, y + i, 1); put(x + w - 1, y + i, 'e', x + w, y + i, 1); }
    }
    for (const k of walls.keys()) gaps.delete(k);
    return { walls, gaps };
  }
  const crosses = ([ax, ay], [bx, by], [cx, cy, dx, dy]) => { // does the line from a to b go through this wall?
    const side = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
    return side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0 && side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0;
  };

  // ---- The picture ----
  const VS = `#version 300 es
in vec3 p;in vec2 t;in vec4 c;uniform mat4 m;out vec2 u;out vec4 k;out vec3 w;void main(){u=t;k=c;w=p;gl_Position=m*vec4(p,1.);}`;
  const FS = `#version 300 es
precision highp float;in vec2 u;in vec4 k;in vec3 w;uniform sampler2D s,b;uniform vec3 eye,amb,fog;uniform float far,relief;uniform vec4 L[8];uniform vec3 C[8];out vec4 o;
// The light map's red points along the picture's u and its green against v, so both are looked up from how the spot moves across the screen.
vec3 unit(vec3 a){return a/max(length(a),1e-12);} // a face in one plain color has no way to go
vec3 way(){vec3 x=dFdx(w),y=dFdy(w);vec2 p=dFdx(u),q=dFdy(u);vec3 n=cross(x,y);n*=dot(n,eye-w)<0.?-1.:1.;float d=p.x*q.y-q.x*p.y;vec3 r=unit((x*q.y-y*p.y)*sign(d)),g=-unit((y*p.x-x*q.x)*sign(d)),m=texture(b,u).xyz*2.-1.;return normalize(r*m.x*relief+g*m.y*relief+normalize(n)*max(m.z,.05));}
void main(){vec4 q=texture(s,u);if(q.a*k.a<.08)discard;vec3 l=amb,n=relief>0.?way():vec3(0);if(relief>0.)l*=.74+.42*max(0.,dot(n,vec3(-.42,-.42,.8)));
for(int i=0;i<8;i++){vec3 t=L[i].xyz-w;float d=max(0.,1.-length(t)/max(L[i].w,.01));l+=C[i]*d*d*(relief>0.?.35+1.1*max(0.,dot(n,normalize(t))):1.);}
q.rgb*=k.rgb*min(l,vec3(1.45));o=vec4(mix(q.rgb,fog*q.a,smoothstep(far*.3,far,distance(w,eye))),q.a)*k.a;}`;
  const SKYV = `#version 300 es
in vec3 p;out vec2 v;void main(){v=p.xy;gl_Position=vec4(p.xy,0.,1.);}`;
  const SKYF = `#version 300 es
precision highp float;in vec2 v;uniform vec3 f,r,up,top,fog;uniform float night,cloud,rain,snow,T;uniform int pass;out vec4 o;
float h(vec2 a){return fract(sin(dot(a,vec2(12.9898,78.233)))*43758.5453);}
float n(vec2 a){vec2 i=floor(a),q=fract(a);q=q*q*(3.-2.*q);return mix(mix(h(i),h(i+vec2(1,0)),q.x),mix(h(i+vec2(0,1)),h(i+1.),q.x),q.y);}
void main(){if(pass==0){vec3 d=normalize(f+v.x*r+v.y*up);float z=max(d.z,0.);vec3 c=mix(fog,top,pow(z,.6));vec2 a=d.xy/(z+.18);
float b=n(a*1.6+T*.012)*.55+n(a*3.7+T*.02)*.3+n(a*8.+T*.03)*.15;c=mix(c,mix(vec3(1.),vec3(.16,.18,.26),night)*(1.-.35*cloud*rain),smoothstep(.78-cloud*.5,.95-cloud*.3,b)*smoothstep(.02,.25,z)*.8);
vec2 g=vec2(atan(d.y,d.x),asin(clamp(d.z,0.,1.)))*34.;c+=night*(1.-cloud)*step(.987,h(floor(g)))*smoothstep(.45,.05,length(fract(g)-.5))*smoothstep(.02,.2,z);o=vec4(c,1);}
else{float a=0.;for(int i=0;i<3;i++){float j=float(i);vec2 q=vec2(length(r)*v.x*(11.+7.*j)+v.y*1.4,v.y*(1.1+.4*j)+T*(3.2+j));float e=h(floor(q)+j*17.);vec2 x=fract(q);
a+=step(1.-rain*.7,e)*smoothstep(.035,0.,abs(x.x-.2-e*.6))*smoothstep(0.,.15,x.y)*smoothstep(.55,.15,x.y)*.4;
q=vec2(length(r)*v.x*(6.+4.*j)+sin(T*.7+j*2.+v.y*3.)*.4,v.y*(5.+3.*j)+T*(.7+.3*j));e=h(floor(q)+j*31.);x=fract(q)-vec2(.2+e*.6,.5);a+=step(1.-snow*.8,e)*smoothstep(.09,.03,length(x))*.8;}o=vec4(vec3(.85,.9,1.)*a,a);}}`;

  const canvas = el('canvas', { id: 'fp-view' }), tags = el('div', { id: 'fp-tags' });
  document.head.append(el('style', { textContent: `
.game-canvas #fp-view{position:absolute;inset:0;width:100%;height:100%;z-index:0;touch-action:none}
body.fx-snap #fp-tags{visibility:hidden}
#fp-tags{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:0;font-family:var(--ui-font)}
#fp-tags div{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:3px;will-change:transform}
#fp-tags b{font-size:13px;font-weight:600;color:#fff;text-shadow:0 0 3px #000,0 1px 3px #000}#fp-tags b.foe{color:#ff8f80}#fp-tags b:empty,#fp-tags span:empty{display:none}
#fp-tags span{max-width:300px;padding:5px 9px;border:1px solid var(--border);border-radius:8px;background:var(--bg);color:var(--text);font-size:14px;line-height:1.35;overflow-wrap:anywhere;text-align:center}` }));

  // A drawing folded over a box, front and top. rows: where each line of the drawing begins and ends, 0 to 1. a by b tiles, high meters.
  // Gives quads of [across, to the front, up, u, v, shade], from -1 (up: 0) to 1. Null for a drawing without a flat front, like a crate seen on its corner or a sack.
  function fold(rows, kind, a, b, high, fine = true) {
    const n = rows.length, all = rows.filter(Boolean), shelf = kind === 'shelf', wide = rows.map(r => r ? r[1] - r[0] : 0), most = Math.max(...wide), V = i => i / n, cap = (v, l, h) => Math.max(l, Math.min(h, v));
    if (!all.length) return null; // an empty picture
    const start = rows.findIndex(Boolean), first = wide.findIndex(w => w >= most * .5), last = rows.findLastIndex(Boolean), x0 = Math.min(...all.map(r => r[0])), x1 = Math.max(...all.map(r => r[1])), row = i => rows[cap(Math.round(i), first, last)] ?? rows[first];
    const sides = d => [r => r && r[0] <= x0 + (x1 - x0) * d, r => r && r[1] >= x1 - (x1 - x0) * d], tall = last + 1 - start;
    if (kind !== 'thin' && (Math.min(...sides(.25).map(f => rows.findLastIndex(f))) + 1 - start < tall * (shelf ? .83 : .95) || Math.max(...sides(.3).map(f => rows.findIndex(f))) - start > tall * (shelf ? .06 : .15))) return null; // it has no corners at the bottom or the top
    const quads = [], quad = (...points) => quads.push(points);
    /** Four walls from line r0 to line r1 of the drawing. The drawing gets narrower downward: from edges t to edges u. */
    const walls = (r0, r1, t, u, z0, z1, I, J) => {
      const spot = (s, f) => { const l = t[0] + (u[0] - t[0]) * s, r = t[1] + (u[1] - t[1]) * s; return [l + (r - l) * f, V(r0 + (r1 - r0) * s)]; };
      const wood = (s, f) => { const i = r0 + (r1 - r0) * (.1 + s * .8), [l, r] = row(i); return [l + (r - l) * f, V(i)]; }; // the plain edge beside the shelves
      const e = Math.min(.3 * a * I, b * J / 2), p = e / (b * J), q = e / (a * I), bent = Math.abs(t[0] - u[0]) + Math.abs(t[1] - u[1]) > .01, whole = [[0, 1, 0, 1]], plank = [[0, 1, .03, .06]], ends = shelf ? plank : [[0, p, 0, q], [p, 1 - p, q, 1 - q], [1 - p, 1, 1 - q, 1]]; // the ends keep their real width, so legs stay legs
      for (const [i0, j0, i1, j1, pieces, k] of [[I, -J, -I, -J, whole, .6], [I, J, I, -J, ends, .74], [-I, -J, -I, J, ends, .74], [-I, J, I, J, whole, 1]]) {
        if (kind === 'thin' && k > .7 && k < .8) continue;
        const down = !bent && pieces !== plank ? 1 : fine ? 6 : 2, over = fine && bent && pieces !== plank ? pieces === whole ? 6 : 2 : 1; // small pieces keep stretched lines straight
        for (const [m, o, f, g] of pieces) if (o - m > .001) for (let n = 0; n < down * over; n++) {
          const at = (c, y, x) => [i0 + (i1 - i0) * c, j0 + (j1 - j0) * c, z1 + (z0 - z1) * y, ...(pieces === plank ? wood : spot)(y, x), k * (.85 + .15 * (z1 + (z0 - z1) * y))];
          const s = Math.floor(n / over) / down, z = s + 1 / down, c = n % over / over, d = c + 1 / over, [m0, m1, f0, f1] = [m + (o - m) * c, m + (o - m) * d, f + (g - f) * c, f + (g - f) * d];
          quad(at(m0, s, f0), at(m1, s, f1), at(m1, z, f1), at(m0, z, f0));
        }
      }
    };
    if (kind === 'thin') { walls(start, last + 1, [x0, x1], [x0, x1], 0, 1, 1, 1); return quads; }
    // Where the top ends and the front begins: at its widest, because what's nearer is drawn bigger. A drawing without perspective: by its proportions.
    const span = last + 1 - first, widest = wide.findIndex((w, i) => i >= first && w >= most * .97) - first, drawn = widest >= span * .15;
    let mid = first + (shelf ? (widest > span * .3 ? .06 : cap(widest / span, .03, 1)) * span : drawn ? Math.min(widest, span * .92) : span * b * .7 / (b * .7 + high * .8));
    let legs = 0; // where it suddenly gets narrower: legs that stand a little inward
    for (let i = Math.round(drawn || kind === 'bed' ? mid : first + span * .3); !shelf && !legs && i < last - 3; i++) if (wide[i] > most * .85 && wide[i + 2] > most * .35 && wide[i] - wide[i + 2] > most * .06) legs = i + 1;
    if (legs && legs < mid + 2) mid = legs - Math.max(1.5, (legs - first) * .12);
    const edge = row(mid), [el, er] = edge, near = er - el, bottom = row(last - tall * .05);
    if (legs) {
      const under = row(legs + 2), I = cap((under[1] - under[0]) / near, .4, 1), J = 1 - Math.min((1 - I) * a / b, .25), z = 1 - (legs - mid) / (last + 1 - mid);
      walls(legs + 1, last + 1, under, bottom[1] - bottom[0] > most * .3 ? bottom : under, 0, z, I, J);
      walls(mid, legs, edge, row(legs - 1), z, 1, 1, 1);
    } else {
      const w = i => { const [l, r] = row(mid + (last - mid) * i); return r - l; }, h = near / 2 * (1 - cap(1 - (1 - w(.95) / w(.4)) / .55, .7, 1.05));
      walls(mid, last + 1, edge, [el + h, er - h], 0, 1, 1, 1);
    }
    const plain = (k, ...points) => quads.unshift(points.map(p => [...p, el + near * .12, V(mid + 1), k])); // one color behind the drawing, for what it leaves empty
    plain(.9, [-1, -1, .995], [1, -1, .995], [1, 1, .995], [-1, 1, .995]);
    if (shelf) for (const [i0, j0, i1, j1, k] of [[1, 1, 1, -1, .68], [-1, -1, -1, 1, .68]]) plain(k, [i0 * .99, j0 * .99, .99], [i1 * .99, j1 * .99, .99], [i1 * .99, j1 * .99, .02], [i0 * .99, j0 * .99, .02]);
    const far = row(first + (mid - first) * .3), flat = mid - first < span * .1, bl = flat ? el : cap(el + (far[0] - el) / .7, el, el + near * .3), br = flat ? er : cap(er + (far[1] - er) / .7, er - near * .3, er); // the far edge, as if it had no round corners
    const top = s => { const back = br - bl, w = back + (near - back) * s; return [near - back < .02 ? 2 * s - 1 : 2 * (1 / back - 1 / w) / (1 / back - 1 / near) - 1, bl + (el - bl) * s, br + (er - br) * s, V(first + (mid - first) * s)]; };
    const steps = near - (br - bl) < .02 ? 1 : fine ? 6 : 2;
    for (let i = 0; i < steps; i++) { const [j, l, r, v] = top(i / steps), [j2, l2, r2, v2] = top((i + 1) / steps); for (let c = 0; c < steps; c += 2) { const [p, q] = [c / steps, Math.min(1, (c + 2) / steps)], at = (f, y, x0, x1, w) => [2 * f - 1, y, 1, x0 + (x1 - x0) * f, w, 1.04]; quad(at(p, j, l, r, v), at(q, j, l, r, v), at(q, j2, l2, r2, v2), at(p, j2, l2, r2, v2)); } }
    return quads;
  }

  let gl, main, sky, still, moving, screen, blank; // the graphics card's side of it
  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    }
    ['p', 't', 'c'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    const at = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); at[n] = gl.getUniformLocation(p, n); }
    return { p, at };
  }
  function start() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
    if (!gl || gl.isContextLost()) throw new Error(gl ? 'the graphics card is still busy. Try again in a moment' : 'your graphics card gives no 3D here');
    main = program(VS, FS); sky = program(SKYV, SKYF);
    [still, moving, screen] = [0, 0, 0].map(() => gl.createBuffer());
    gl.bindBuffer(gl.ARRAY_BUFFER, screen); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), gl.STATIC_DRAW);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    blank = el('canvas', { width: 1, height: 1 });
    const g = blank.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1, 1);
  }
  const bind = (b, size) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); [[0, 3, 0], [1, 2, 12], [2, 4, 20]].forEach(([i, n, at]) => { if (size) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, at); } else gl.disableVertexAttribArray(i); }); };

  // Textures, each made the first time it's in sight and dropped when it hasn't been for a while.
  const seen = new Map(); let turnNo = 0;
  function use(id, src, frame, unit = 0) { // src: the picture it comes from. frame: the piece of a sheet that's needed
    gl.activeTexture(gl.TEXTURE0 + unit);
    let t = seen.get(id);
    if (!t || t.src !== src) {
      if (t) gl.deleteTexture(t.tex);
      let from = src;
      if (frame) { from = el('canvas', { width: Math.min(512, frame.cutWidth), height: Math.min(512, frame.cutHeight) }); from.getContext('2d').drawImage(src, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight, 0, 0, from.width, from.height); }
      t = { src, tex: gl.createTexture() };
      seen.set(id, t);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const wrap = frame ? gl.CLAMP_TO_EDGE : gl.REPEAT, sharp = gl.getExtension('EXT_texture_filter_anisotropic');
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      if (sharp && !frame) gl.texParameteri(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    } else gl.bindTexture(gl.TEXTURE_2D, t.tex);
    t.turn = turnNo;
  }
  function tidy(rest = 1800) { for (const [id, t] of seen) if (turnNo - t.turn >= rest) { gl?.deleteTexture(t.tex); seen.delete(id); } }
  const lightMap = (s, key) => window.__light?.opt.relief && s.textures.exists(key) && s.textures.get(key).dataSource[0]?.image || null; // its light map
  const picture = (s, key) => { const i = s.textures.exists(key) && s.textures.get(key).getSourceImage(); return i?.width ? i : null; };

  // points: [x, y, z, u, v, shade, alpha], in order around the shape
  function shape(out, points, tint = WHITE) {
    const put = ([x, y, z, u, v, k = 1, a = 1]) => out.push(x, y, z, u, v, tint[0] * k, tint[1] * k, tint[2] * k, a);
    for (let i = 1; i < points.length - 1; i++) { put(points[0]); put(points[i]); put(points[i + 1]); }
  }

  // ---- What stands still: floors, walls, ceilings and roofs. Made again only when the place changes ----
  let built = { key: '' };
  const roofed = r => r.wall && !/dirt|grass/.test(r.ground ?? '');
  const ROOFS = [[1.3, .78, .7], [.95, 1.15, 1.6], [1.15, 1, .85], [.95, 1.2, 1.05], [1.3, 1.1, 1]];
  function face(s, kit, mat, color) { // the front of a wall, without the top edge you see from above: three tiles side by side
    const raise = Number(kit.match(/\d+/)?.[0] ?? 28), parts = [0, 1, 2].map(i => picture(s, s.wallPiece(`wall-${kit}-${mat}-rh_${i}`, mat, color)));
    if (parts.some(p => !p)) return blank; // still loading: the walls are made again when it's there
    const c = el('canvas', { width: 384, height: 224 }), g = c.getContext('2d');
    parts.forEach((p, i) => g.drawImage(p, 0, p.height * 6 / (raise + 6), p.width, p.height * raise / (raise + 6), i * 128, 0, 128, 224));
    return c;
  }
  function build(s, w, key) {
    const data = [], floors = [], solids = [], H = w.gridSize[1], me = w.player.pos;
    const batch = (list, id, src, make) => { const from = data.length / 9; make(data); if (data.length / 9 > from) list.push({ id, src, from, count: data.length / 9 - from }); };
    for (const [id, t] of [...s.groundTiles].sort((a, b) => (a[1].node?.depth ?? 0) - (b[1].node?.depth ?? 0))) {
      const [x, y] = t.cell, [tw, th] = t.size, k = PX / t.step, e = t.ext ?? [0, 0, 0, 0], g = t.fade;
      if (x - me[0] > 90 || me[0] - x - tw > 90 || y - me[1] > 90 || me[1] - y - th > 90) continue;
      batch(floors, t.texKey, () => picture(s, t.texKey), o => {
        const flat = (x0, y0, x1, y1, a) => shape(o, [[x0, y1, 0, x0 * k, -y1 * k, 1, a[0]], [x1, y1, 0, x1 * k, -y1 * k, 1, a[1]], [x1, y0, 0, x1 * k, -y0 * k, 1, a[2]], [x0, y0, 0, x0 * k, -y0 * k, 1, a[3]]]);
        if (!g) { // soft edges where the game has them
          const xs = [x - e[0], x, x + tw, x + tw + e[1]], ys = [y - e[3], y, y + th, y + th + e[2]], on = (i, j) => (i === 1 || i === 2) && (j === 1 || j === 2) ? 1 : 0;
          for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (xs[i + 1] > xs[i] && ys[j + 1] > ys[j]) flat(xs[i], ys[j], xs[i + 1], ys[j + 1], [on(i, j + 1), on(i + 1, j + 1), on(i + 1, j), on(i, j)]);
          return;
        }
        for (let j = 0; j < th; j++) for (let i = 0, run = 0; i < tw; i++) {
          const at = (a, b) => g[b * (tw + 1) + a], a = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], top = y + th - j;
          if (a.every(v => v >= 1)) { run++; if (i === tw - 1) flat(x + tw - run, top - 1, x + tw, top, [1, 1, 1, 1]); continue; }
          if (run) flat(x + i - run, top - 1, x + i, top, [1, 1, 1, 1]);
          run = 0;
          if (a.some(v => v > 0)) flat(x + i, top - 1, x + i + 1, top, a);
        }
      });
    }
    for (const t of s.terrainLayer?.tiles.values() ?? []) { // water and paths
      const b = t.img.getBounds(), [x0, y1, x1, y0] = [b.x / PX, H - b.y / PX, b.right / PX, H - b.bottom / PX], key = t.img.texture.key;
      batch(floors, key, () => picture(s, key), o => shape(o, [[x0, y1, 0, 0, 0], [x1, y1, 0, 1, 0], [x1, y0, 0, 1, 1], [x0, y0, 0, 0, 1]]));
    }
    const { walls, gaps } = edges(w.regions), kit = s.textures.getTextureKeys().map(k => k.match(/^wall-(\w+)-\w+-rh_0$/)?.[1]).find(Boolean) ?? 'raised28', faces = new Map();
    const of = (mat, color) => { const id = `${mat}|${color ?? ''}`; if (!faces.has(id)) faces.set(id, { c: face(s, kit, mat, color), o: [] }); return faces.get(id); };
    const side = (o, x0, y0, x1, y1, z0, z1, k) => { const a = (x0 === x1 ? y0 : x0) / 3, b = (x0 === x1 ? y1 : x1) / 3, v = z => (TOP - z) / .875; shape(o, [[x0, y0, z1, a, v(z1), k], [x1, y1, z1, b, v(z1), k], [x1, y1, z0, b, v(z0), k * .72], [x0, y0, z0, a, v(z0), k * .72]]); };
    const box = (o, { x, y, v }, z0, z1, before, after) => { // one tile of wall, as thick as a wall is
      const a = (v ? y : x) - (before ? 0 : THICK * .98), b = (v ? y : x) + 1 + (after ? 0 : THICK * .98), k = v ? .84 : 1, c = v ? x : y;
      const p = (l, d) => v ? [c + d, l] : [l, c + d];
      for (const d of [-THICK, THICK]) side(o, ...p(a, d), ...p(b, d), z0, z1, k);
      for (const [l, done] of [[a, before], [b, after]]) if (!done) side(o, ...p(l, -THICK), ...p(l, THICK), z0, z1, k * .9);
      if (z0) shape(o, [[...p(a, -THICK), z0, 0, 0, .5], [...p(b, -THICK), z0, .3, 0, .5], [...p(b, THICK), z0, .3, .2, .5], [...p(a, THICK), z0, 0, .2, .5]]);
    };
    const beside = (m, { x, y, v }, d) => m.has(v ? `${x},${y + d},1` : `${x + d},${y},0`);
    for (const e of walls.values()) box(of(e.r.wall, e.r.wallColor).o, e, 0, TOP, beside(walls, e, -1), beside(walls, e, 1));
    for (const e of gaps.values()) if (roofed(e.r)) box(of(e.r.wall, e.r.wallColor).o, e, 2.15, TOP, true, true); // over the door
    const inside = (a, b) => a !== b && a.position.every((p, i) => p >= b.position[i] && p + a.size[i] <= b.position[i] + b.size[i]) && (a.size[0] * a.size[1] < b.size[0] * b.size[1] || a.id > b.id);
    const houses = w.regions.filter(roofed), wood = of('wood').o, tiles = [];
    for (const r of houses.filter(r => !houses.some(o => inside(r, o)))) {
      const [x, y] = r.position, [a, b] = r.size, c = .45, x0 = x - c, y0 = y - c, x1 = x + a + c, y1 = y + b + c, half = Math.min(a, b) / 2 + c, up = TOP + Math.min(4, half * .7), slope = Math.hypot(half, up - TOP) / .875;
      shape(wood, [[x, y, TOP - .01, 0, 0], [x + a, y, TOP - .01, a / 3, 0], [x + a, y + b, TOP - .01, a / 3, b / .875], [x, y + b, TOP - .01, 0, b / .875]], [.62, .6, .58]);
      const wide = a >= b, r0 = wide ? [x0 + half, (y0 + y1) / 2] : [(x0 + x1) / 2, y0 + half], r1 = wide ? [x1 - half, (y0 + y1) / 2] : [(x0 + x1) / 2, y1 - half], tint = ROOFS[(x * 7 + y * 3) % ROOFS.length] ?? ROOFS[0];
      const roof = (p, q, m, n, k) => { const along = ([u, v]) => (p[0] === q[0] ? v : u) / 3; shape(tiles, [[...m, up, along(m), 0, k], [...n, up, along(n), 0, k], [...q, TOP, along(q), slope, k], [...p, TOP, along(p), slope, k]], tint); };
      if (wide) { roof([x0, y0], [x1, y0], r0, r1, 1.05); roof([x0, y1], [x1, y1], r0, r1, .95); roof([x0, y0], [x0, y1], r0, r0, .85); roof([x1, y0], [x1, y1], r1, r1, .85); }
      else { roof([x0, y0], [x0, y1], r0, r1, .9); roof([x1, y0], [x1, y1], r0, r1, .9); roof([x0, y0], [x1, y0], r0, r0, 1.05); roof([x0, y1], [x1, y1], r1, r1, .95); }
    }
    for (const [id, f] of faces) batch(solids, `face|${id}`, () => f.c, o => { for (const n of f.o) o.push(n); });
    batch(solids, 'face|wood|', () => faces.get('wood|').c, o => { for (const n of tiles) o.push(n); });
    gl.bindBuffer(gl.ARRAY_BUFFER, still); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    built = { key, floors, solids, me: [...me], walls: [...walls.values()].map(({ x, y, v }) => [x, y, v ? x : x + 1, v ? y + 1 : y]), loading: [...faces.values()].some(f => f.c === blank) };
  }

  // ---- What moves: people, things and doors, each a flat picture that turns toward you ----
  const trims = new WeakMap();
  function trim(img) { // the part of a picture that isn't empty: left, top, right, bottom, 0 to 1
    let t = trims.get(img);
    if (t) return t;
    const n = 64, g = el('canvas', { width: n, height: n }).getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data;
    t = [n, n, 0, 0];
    for (let i = 0; i < n * n; i++) if (d[i * 4 + 3] > 60) { const x = i % n, y = i / n | 0; t = [Math.min(t[0], x), Math.min(t[1], y), Math.max(t[2], x + 1), Math.max(t[3], y + 1)]; }
    t = t[2] ? t.map(v => v / n) : [0, 0, 1, 1];
    t.rows = Array.from({ length: n }, (_, y) => { const on = x => d[(y * n + x) * 4 + 3] > 60; let l = 0, r = n; while (l < n && !on(l)) l++; while (r > l && !on(r - 1)) r--; return r > l ? [l / n, r / n] : null; });
    trims.set(img, t);
    return t;
  }
  let shade;
  function shadow() {
    if (shade) return shade;
    shade = el('canvas', { width: 64, height: 64 });
    const g = shade.getContext('2d'), r = g.createRadialGradient(32, 32, 4, 32, 32, 31);
    r.addColorStop(0, '#000a'); r.addColorStop(1, '#0000'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return shade;
  }
  const lying = (list, id, src, frame, cx, cy, w, h, alpha = 1) => { const o = []; shape(o, [[cx - w / 2, cy + h / 2, .01, 0, 0, 1, alpha], [cx + w / 2, cy + h / 2, .01, 1, 0, 1, alpha], [cx + w / 2, cy - h / 2, .01, 1, 1, 1, alpha], [cx - w / 2, cy - h / 2, .01, 0, 1, 1, alpha]]); list.push({ id, src, frame, o }); };
  function gather(s, w, cam) {
    const flat = [], up = [], decor = [], [ex, ey] = cam.eye, kit = built.kit, R = window.__rooms;
    for (const e of w.entities) {
      if (e === w.player || !e.pos || e.id === w.player.attachment?.to) continue; // you, and what you're sitting in
      const [x, y] = middle(e), dx = x - ex, dy = y - ey, away = Math.hypot(dx, dy), deep = dx * cam.f[0] + dy * cam.f[1];
      if (Math.abs(dx * cam.r[0] + dy * cam.r[1]) > Math.max(0, deep) * cam.h * 1.3 + 4) continue; // beside the screen
      if (away > cam.far || deep < .3 && !(e.objectTemplate?.door || (e.objectTemplate?.heightM ?? 1) <= .15)) continue;
      const v = s.views.get(e.id), lit = cam.over === e.id ? [1.3, 1.3, 1.3] : WHITE;
      if (!v || e.attachment && !v.container.visible) continue; // inside something closed
      if (e.objectTemplate?.door) { door(s, e, v, up, away, cam); continue; }
      const stand = (id, src, frame, wide, high, sink, [u0, v0, u1, v1], extra = {}) => { // upright, toward you, on its feet
        const [rx, ry] = cam.r, tip = (v.toppled ?? 0) * Math.PI / 2, c = Math.cos(tip), n = Math.sin(tip), o = [];
        const p = (l, z, a, b) => { const q = l * c - (z - high * .36) * n, t = l * n + z * c + n * wide * .17; return [x + rx * q, y + ry * q, t, a, b]; };
        shape(o, [p(-wide / 2, high - sink, u0, v0), p(wide / 2, high - sink, u1, v0), p(wide / 2, -sink, u1, v1), p(-wide / 2, -sink, u0, v1)], lit);
        up.push({ id, src, frame, map: lightMap(s, extra.sheet ?? id), o, e, deep, away, at: [x, y], wide, high: high - sink, ...extra });
      };
      const sheet = v.charTex && s.textures.exists(v.charTex) ? s.textures.get(v.charTex) : null;
      if (sheet) {
        const k = 2.65 / 56, m = v.charSprite, step = e.moving && !e.dead ? mod(Number(m?.frame?.name) || 0, 8) : 0;
        const f = row(e.facingDeg ?? (e.type === 'object' ? [270, 180, 90, 0][(e.rot ?? 0) % 4] : 270), Math.atan2(dy, dx) / RAD) * 8 + step, frame = sheet.get(f);
        const high = (m?.displayHeight ?? 56) * k, wide = (m?.displayWidth ?? 56) * k;
        lying(flat, 'shadow', shadow(), null, x, y, wide * .42, wide * .3);
        stand(`${v.charTex}|${f}`, frame.source.image, frame, wide, high, high * .14, [0, 0, 1, 1], { head: high * .74, sheet: v.charTex, soft: .55 });
        continue;
      }
      const src = v.sprite?.visible !== false && v.sprite && picture(s, v.sprite.texture.key);
      if (!src) continue;
      const key = v.sprite.texture.key, t = trim(src), like = (t[2] - t[0]) * src.width / ((t[3] - t[1]) * src.height), tall = e.type === 'npc' ? 1.7 : e.objectTemplate?.heightM ?? 1, fit = R.fit(e, t, src.width, src.height), kind = e.type === 'npc' ? 'npc' : R.kindOf(e.objectTemplate ?? e);
      if (fit.low) { lying(flat, key, src, null, x, y, fit.w, fit.h); up.push({ e, deep, away, at: [x, y], floor: true }); continue; }
      const boxy = /box|shelf|table|bed/.test(kind) && !/\b(chair|stool|sofa|couch|throne|pew|seat|stairs?|stair\w+|ladder|(?<!(work|tool|craft|alchemy|potion)\s?)bench(es)?)s?\b/i.test(e.name), thin = /\b(fence|railing|palisade|door)\b/i.test(e.name);
      const broad = boxy && e.objectTemplate && R.turned(e.objectTemplate), [sx, sy] = e.size, look = (broad ? sx >= sy ? 270 : 0 : [270, 180, 90, 0][(e.rot ?? 0) % 4]) * RAD, [a, b] = broad ? [Math.max(sx, sy), Math.min(sx, sy)] : (e.rot ?? 0) % 2 ? [sy, sx] : [sx, sy], // shelves and cabinets show their broad side
        top = kind === 'bed' ? Math.min(.7, tall) : tall, as = `${kind}|${a}|${b}|${top}|${thin}`;
      if (boxy && t.as !== as) { t.as = as; [t.box, t.plain] = [true, false].map(fine => fold(t.rows, thin ? 'thin' : kind, a, b, top, fine)); }
      if (boxy && t.box) { // furniture stands still: its picture is folded over a box, front and top
        const small = a * b === 1 ? Math.min(.96, .5 + .5 * tall) : .96, w = a * small / 2, d = thin ? .05 : b * small / 2, [fx, fy] = [Math.cos(look), Math.sin(look)], o = [];
        const ei = dx * fy - dy * fx, ej = -dx * fx - dy * fy, edgeOn = ([p, q]) => p[2] === q[2] && (p[0] === q[0] && p[1] !== q[1] ? Math.abs(ei - p[0] * w) : p[1] === q[1] && Math.abs(p[1]) > .5 ? Math.abs(ej - p[1] * d) : 9) < away * .07; // a side seen edge-on is only a dark line
        for (const q of away < 7 ? t.box : t.plain) if (q[2][2] === q[0][2] || !edgeOn(q)) shape(o, q.map(([i, j, z, u, v, k]) => [x - fy * i * w + fx * j * d, y + fx * i * w + fy * j * d, z * top, u, v, k]), lit);
        lying(flat, 'shadow', shadow(), null, x, y, e.size[0] * small * 1.35, e.size[1] * small * 1.35);
        up.push({ id: key, src, map: lightMap(s, key), o, e, deep, away, at: [x, y], wide: Math.max(w, d) * 2, high: top, head: top });
        continue;
      }
      // Round and thin things look the same from every side, so they turn with you.
      const solid = boxy ? Math.min(fit.wide, (tall + b * .4) * like) : 0, high = solid ? solid / like : kind === 'tree' ? fit.high / Math.min(4.4, Math.max(2.2, tall * .85)) * Math.min(7, Math.max(2.4, tall)) : kind === 'stall' ? Math.max(2.3, tall) : kind === 'round' ? tall + e.size[1] * .22 : tall;
      const wide = solid || (/tree|pole|plant/.test(kind) ? high * like : kind === 'npc' ? high * like : Math.min(fit.wide, high * like * 1.4));
      lying(flat, 'shadow', shadow(), null, x, y, Math.max(.5, Math.min(wide, e.size[0] * 1.2)) * 1.1, Math.max(.4, Math.min(wide, e.size[1] * 1.2)) * .8);
      stand(key, src, null, wide, high, .02, t, { head: high });
    }
    for (const i of R.around()) { // rugs, wall pictures, plants
      const dx = i.x - ex, dy = i.y - ey, away = Math.hypot(dx, dy), deep = dx * cam.f[0] + dy * cam.f[1], id = `decor-${i.pic}`;
      if (away > Math.min(cam.far, 40) || deep < (i.on === 'floor' ? -4 : .2)) continue;
      const o = [], [a, b] = i.flip ? [1, 0] : [0, 1];
      if (i.on === 'floor') { shape(o, [[i.x - i.w / 2, i.y + i.h / 2, .008, a, 0], [i.x + i.w / 2, i.y + i.h / 2, .008, b, 0], [i.x + i.w / 2, i.y - i.h / 2, .008, b, 1], [i.x - i.w / 2, i.y - i.h / 2, .008, a, 1]]); flat.unshift({ id, src: i.img, frame: null, o }); continue; }
      if (i.on === 'wall') {
        const y = i.row - THICK - .015, k = 1.45, z = i.light ? 1.75 : 1.6, w = i.wide * k / 2, h = i.h * k / 2;
        if (ey < y) shape(o, [[i.x - w, y, z + h, 0, 0], [i.x + w, y, z + h, 1, 0], [i.x + w, y, z - h, 1, 1], [i.x - w, y, z - h, 0, 1]]);
      } else {
        const w = i.wide / 2, [rx, ry] = cam.r;
        lying(flat, 'shadow', shadow(), null, i.x, i.y, i.wide * .9, i.wide * .5);
        shape(o, [[i.x - rx * w, i.y - ry * w, i.h - .02, a, 0], [i.x + rx * w, i.y + ry * w, i.h - .02, b, 0], [i.x + rx * w, i.y + ry * w, -.02, b, 1], [i.x - rx * w, i.y - ry * w, -.02, a, 1]]);
      }
      if (o.length) decor.push({ id, src: i.img, o, deep });
    }
    const far = (a, b) => b.deep - a.deep;
    return { flat, up: up.sort(far), decor: decor.sort(far) };
  }
  function door(s, e, v, up, away, cam) {
    const kind = e.objectTemplate.door, tall = e.objectTemplate.heightM ?? 2.1, upright = e.size[0] === 0, [x, y] = e.pos, long = e.size[upright ? 1 : 0], open = v.doorOpen ?? 0, color = s.doorInfos?.get(e.id)?.color;
    const [mx, my] = middle(e), leaves = long > 1 ? 2 : 1, len = long / leaves, wide = Math.min(1, len / 1.5);
    for (let i = 0; i < leaves; i++) {
      const base = `wall-${built.kit}-door-${kind}-hl`, key = s.recoloredPiece(i ? base.replace(/l$/, 'r') : base, base, color), src = picture(s, key);
      if (!src) continue;
      const reach = kind === 'curtain' ? len * (1 - .8 * open) : len, turn = kind === 'curtain' ? 0 : open * 82 * RAD, from = i ? long : 0, dir = i ? -1 : 1, a = Math.cos(turn) * reach * dir, b = Math.sin(turn) * reach, o = [];
      const p = (l, d, z, u, t) => [...(upright ? [x + d, y + l] : [x + l, y + d]), z, u, t], [h, k] = i ? [1, 1 - wide] : [1 - wide, 1];
      shape(o, [p(from, 0, tall, h, .02), p(from + a, b, tall, k, .02), p(from + a, b, .02, k, .98), p(from, 0, .02, h, .98)], cam.over === e.id ? [1.3, 1.3, 1.3] : WHITE);
      up.push({ id: key, src, o, e, deep: (mx - cam.eye[0]) * cam.f[0] + (my - cam.eye[1]) * cam.f[1], away, at: [mx, my], wide: long, high: tall, head: tall, shut: open < .3 && /door|curtain/.test(kind) ? upright ? [x, y, x, y + long] : [x, y, x + long, y] : null });
    }
  }

  // ---- Looking and drawing ----
  let on = false, again = false, yaw = Math.PI / 2, tilt = 0, scene = null, stamp = '', loop = 0, last = 0, items = [], cam = null, drag = null, mouse = null, over = null, walked = 0;
  const held = new Set(), labels = new Map();
  function camera(p, W, H, s) {
    const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(tilt), Math.sin(tilt)], [x, y] = middle(p);
    const f = [cy * cp, sy * cp, sp], r = [sy, -cy, 0], up = [-cy * sp, -sy * sp, cp], v = Math.tan(opt.fov * RAD / 2), h = v * W / H, near = .06, end = 160, eye = [x, y, EYE + Math.sin(walked * 7) * .025];
    const dot = a => -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]), A = (end + near) / (end - near), B = -2 * end * near / (end - near), haze = s.weather?.current?.haze ?? 0;
    return { eye, f, r, up, h, v, W, H, over: over?.id, far: 75 - 45 * Math.min(1, haze),
      m: [r[0] / h, up[0] / v, f[0] * A, f[0], r[1] / h, up[1] / v, f[1] * A, f[1], r[2] / h, up[2] / v, f[2] * A, f[2], dot(r) / h, dot(up) / v, dot(f) * A + B, dot(f)] };
  }
  function project(c, x, y, z) { // where a point is on the screen
    const d = [x - c.eye[0], y - c.eye[1], z - c.eye[2]], dot = a => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], deep = dot(c.f);
    return { deep, x: (dot(c.r) / deep / c.h + 1) * c.W / 2, y: (1 - dot(c.up) / deep / c.v) * c.H / 2 };
  }
  const hidden = (to, but) => { const me = [cam.eye[0], cam.eye[1]]; return built.walls.some(l => crosses(me, to, l)) || items.some(i => i.shut && i.e !== but && crosses(me, to, i.shut)); };

  function draw(now) {
    const s = window.__vivScene, w = S.world, p = w?.player, host = s?.game?.canvas?.parentElement;
    if (!p?.pos || !host?.isConnected || s !== scene || p.dead || s.cb.isGodMode()) { stop(); again = true; return; }
    const dt = Math.min(.1, (now - last) / 1000);
    last = now; turnNo++;
    const keys = (held.has('KeyQ') || held.has('ArrowLeft') ? 1 : 0) - (held.has('KeyE') || held.has('ArrowRight') ? 1 : 0), input = Object.getPrototypeOf(s).moveInput.call(s);
    yaw += keys * dt * 2.2;
    if (p.moving) walked += dt;
    if (opt.turn && !drag && !keys && p.moving && !input[0] && !input[1] && p.facingDeg !== undefined) { // walking somewhere by itself: look where you're going
      const off = mod(p.facingDeg * RAD - yaw + Math.PI, Math.PI * 2) - Math.PI;
      yaw += off * Math.min(1, dt * 3);
    }
    const dpr = Math.min(1.5, devicePixelRatio || 1), W = host.clientWidth, H = host.clientHeight;
    if (!W || !H) return;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    canvas.style.opacity = 1 - (s.cameras.main.fadeEffect?.alpha ?? 0); // the game fades to black
    canvas.classList.toggle('paused-grey', s.game.canvas.classList.contains('paused-grey'));
    if (turnNo % 20 === 1) stamp = [...s.groundTiles.values()].map(t => t.texKey).join() + [...s.terrainLayer?.tiles.values() ?? []].map(t => t.img.texture?.key).join();
    const key = `${w.regionsRev}|${w.regions.length}|${stamp}`;
    if (key !== built.key || Math.hypot(p.pos[0] - built.me[0], p.pos[1] - built.me[1]) > 30 || built.loading && turnNo % 60 === 0) build(s, w, key);
    built.kit ??= s.textures.getTextureKeys().map(k => k.match(/^wall-(\w+)-door-/)?.[1]).find(Boolean) ?? 'raised28';
    cam = camera(p, W, H, s);
    const { flat, up, decor } = gather(s, w, cam);
    items = up;

    const sky0 = s.weather?.current ?? {}, night = s.ambientNight ?? 0, hour = mod(w.gameTimeSecs, 86400) / 3600, dusk = Math.max(0, 1 - Math.min(Math.abs(hour - 6.2), Math.abs(hour - 19.5)) / 1.3) * (1 - (sky0.clouds ?? 0) * .6);
    const grey = Math.min(1, (sky0.desat ?? 0) + (sky0.rain ?? 0) * .6 + (sky0.haze ?? 0) * .6), hue = c => [c >> 16 & 255, c >> 8 & 255, c & 255].map(v => v / 255);
    let top = mix(mix([.25, .5, .82], [.5, .55, .6], grey), [.03, .045, .13], night), low = mix(mix([.74, .84, .92], [.6, .64, .67], grey), [.07, .09, .17], night);
    low = mix(mix(low, [.95, .6, .38], dusk * .75), mix(hue(sky0.hazeColor ?? 0xd8dee3), [.07, .09, .17], night * .8), Math.min(.8, sky0.haze ?? 0)); top = mix(top, [.36, .33, .52], dusk * .5);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const overlay = pass => {
      gl.useProgram(sky.p); gl.bindBuffer(gl.ARRAY_BUFFER, screen);
      gl.enableVertexAttribArray(0); gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.uniform3fv(sky.at.f, cam.f); gl.uniform3fv(sky.at.r, cam.r.map(v => v * cam.h)); gl.uniform3fv(sky.at.up, cam.up.map(v => v * cam.v)); gl.uniform3fv(sky.at.top, top); gl.uniform3fv(sky.at.fog, low);
      gl.uniform1f(sky.at.night, night); gl.uniform1f(sky.at.cloud, Math.min(1, sky0.clouds ?? 0)); gl.uniform1f(sky.at.rain, Math.min(1, sky0.rain ?? 0)); gl.uniform1f(sky.at.snow, Math.min(1, sky0.snow ?? 0)); gl.uniform1f(sky.at.T, now / 1000 % 3600); gl.uniform1i(sky.at.pass, pass);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    overlay(0);
    gl.enable(gl.BLEND); gl.useProgram(main.p);
    gl.uniformMatrix4fv(main.at.m, false, cam.m); gl.uniform3fv(main.at.eye, cam.eye); gl.uniform3fv(main.at.fog, low); gl.uniform1f(main.at.far, cam.far);
    gl.uniform1i(main.at.s, 0); gl.uniform1i(main.at.b, 1);
    gl.uniform3fv(main.at.amb, mix(mix([1, 1, 1], [1, .9, .8], dusk * .6), [.47, .52, .74], night));
    const high = w.gridSize[1], lamps = [...s.entityLights?.values() ?? []].map(({ light: l }) => ({ l, x: l.x / PX, y: high - l.y / PX })).map(l => ({ ...l, d: Math.hypot(l.x - cam.eye[0], l.y - cam.eye[1]) })).sort((a, b) => a.d - b.d).slice(0, 8);
    const L = new Float32Array(32), C = new Float32Array(24), glow = .5 + 2.7 * night; // ponytail: lamps shine through walls; a shadow map if anyone minds
    lamps.forEach(({ l, x, y }, i) => { L.set([x, y, 1.2, l.radius / PX], i * 4); C.set([l.color.r, l.color.g, l.color.b].map(v => v * l.intensity * glow), i * 3); });
    gl.uniform4fv(main.at.L, L); gl.uniform3fv(main.at.C, C);

    const run = (list, buffer) => { bind(buffer, true); for (const b of list) { const src = typeof b.src === 'function' ? b.src() : b.src; if (!src) continue; if (b.map) use(`${b.id} light`, b.map, b.frame, 1); use(b.id, src, b.frame); gl.uniform1f(main.at.relief, b.map ? b.soft ?? 1 : 0); gl.drawArrays(gl.TRIANGLES, b.from, b.count); } };
    run(built.floors, still);
    const solid = [...decor, ...up.filter(i => i.o)].sort((a, b) => b.deep - a.deep), drawn = [...flat, ...solid], all = [];
    for (const i of drawn) { i.from = all.length / 9; i.count = i.o.length / 9; for (const n of i.o) all.push(n); }
    gl.bindBuffer(gl.ARRAY_BUFFER, moving); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(all), gl.STREAM_DRAW);
    run(flat, moving);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    run(built.solids, still);
    run(solid, moving);
    if (sky0.rain > .02 || sky0.snow > .02) { gl.disable(gl.DEPTH_TEST); overlay(1); }
    if (turnNo % 300 === 0) tidy();

    if (mouse && !drag && turnNo % 5 === 0) { over = pick(mouse[0], mouse[1])?.e ?? null; canvas.style.cursor = over ? 'pointer' : 'grab'; }
    tag();
    if (turnNo % 6 === 0) window.__helper?.compass?.();
  }

  // ---- Names and what people say ----
  function tag() {
    const want = new Set();
    for (const i of items) {
      const talk = i.e.type !== 'object' && i.away < 22 ? i.e.speech?.text ?? '' : '', name = i.e === over || opt.names && i.e.type === 'npc' && !i.e.dead && i.away < 9 ? i.e.name ?? '' : '';
      if (!talk && !name || want.has(i.e.id)) continue;
      const at = project(cam, ...i.at, (i.head ?? .2) + .12);
      if (at.deep < .4 || at.x < -80 || at.x > cam.W + 80 || hidden(i.at, i.e)) continue;
      want.add(i.e.id);
      let t = labels.get(i.e.id);
      if (!t) { t = { say: el('span'), name: el('b') }; t.box = el('div', {}, t.say, t.name); labels.set(i.e.id, t); tags.append(t.box); }
      if (t.say.textContent !== talk) t.say.textContent = talk;
      if (t.name.textContent !== name) t.name.textContent = name;
      t.name.className = i.e.hostile || i.e.stance === 'hostile' ? 'foe' : '';
      t.box.style.transform = `translate(${Math.round(Math.max(talk ? 155 : 0, Math.min(cam.W - (talk ? 155 : 0), at.x)))}px,${Math.round(Math.max(talk ? 175 : 30, at.y))}px) translate(-50%,-100%)`;
      t.box.style.zIndex = 999 - Math.round(i.away * 10);
    }
    for (const [id, t] of labels) if (!want.has(id)) { t.box.remove(); labels.delete(id); }
  }

  // ---- Clicking: what's under the mouse, handed to the game the way its own view does ----
  function ground(x, y) { // the spot on the floor under the mouse
    const a = (x / cam.W * 2 - 1) * cam.h, b = (1 - y / cam.H * 2) * cam.v, d = [0, 1, 2].map(i => cam.f[i] + cam.r[i] * a + cam.up[i] * b), t = -cam.eye[2] / d[2];
    return d[2] < -.02 && t < 40 ? [cam.eye[0] + d[0] * t, cam.eye[1] + d[1] * t] : null;
  }
  function pick(x, y) {
    const g = ground(x, y);
    for (let n = items.length - 1; n >= 0; n--) { // the nearest first
      const i = items[n];
      if (i.floor) { if (g && g.every((v, k) => v >= i.e.pos[k] && v <= i.e.pos[k] + i.e.size[k]) && !hidden(i.at, i.e)) return i; continue; }
      if (i.deep < .2) continue;
      const a = project(cam, ...i.at, i.high), b = project(cam, ...i.at, 0), half = i.wide / 2 / b.deep / cam.h * cam.W / 2 * (i.frame ? .5 : .9);
      if (a.deep > .1 && Math.abs(x - a.x) < half && y > a.y + (i.frame ? (b.y - a.y) * .15 : 0) && y < b.y && !hidden(i.at, i.e)) return i;
    }
    return null;
  }
  function click(e) {
    const cb = scene.cb, box = canvas.getBoundingClientRect(), x = e.clientX - box.x, y = e.clientY - box.y, hit = pick(x, y)?.e, right = e.button === 2;
    if (cb.isTargeting()) { if (right) cb.onPickTarget(null); else if (hit) cb.onPickTarget(hit.id, e.shiftKey); return; }
    if (hit && !right && !e.shiftKey && window.__fight?.click(hit)) return;
    if (hit && !right && !e.shiftKey) return cb.onEntityMenu(hit.id, e.clientX, e.clientY);
    cb.notifyInput(); window.__helper?.unfollow?.();
    if (hit) return cb.onInteractEntity(hit.id);
    const g = ground(x, y);
    if (g && !built.walls.some(l => crosses([cam.eye[0], cam.eye[1]], g, l))) cb.onGroundClick(g.map(Math.floor));
  }
  canvas.addEventListener('pointerdown', e => { if (e.button === 1) return; canvas.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, moved: false }; });
  canvas.addEventListener('pointermove', e => {
    const box = canvas.getBoundingClientRect();
    mouse = [e.clientX - box.x, e.clientY - box.y];
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
    if (!drag.moved) { drag = { x: e.clientX, y: e.clientY, moved: true }; canvas.style.cursor = 'grabbing'; }
    yaw -= (e.clientX - drag.x) * .004; tilt = Math.max(-1.2, Math.min(1.2, tilt - (e.clientY - drag.y) * .004));
    drag.x = e.clientX; drag.y = e.clientY;
  });
  canvas.addEventListener('pointerup', e => { const d = drag; drag = null; if (d && !d.moved && cam) try { click(e); } catch (err) { stop(err); } });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('pointerleave', () => { mouse = over = null; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); seen.clear(); gl = null; stop(new Error('the graphics card was reset. Try again in a moment')); });

  // ---- On and off ----
  function stop(err) {
    if (!on) return;
    on = false;
    cancelAnimationFrame(loop);
    if (scene) { delete scene.moveInput; delete scene.viewRect; scene.cameras?.main?.setAlpha(1); }
    scene = over = drag = null; items = []; held.clear();
    tidy(0); // Forge can use the memory
    canvas.remove(); tags.remove(); tags.replaceChildren(); labels.clear();
    if (err) { console.warn('[first person]', err); toast(`First person stopped: ${err.message}`); }
    window.__helper?.compass?.();
  }
  function toggle(quiet) {
    again = false;
    if (on) return stop();
    const s = window.__vivScene, p = S.world?.player, host = s?.game?.canvas?.parentElement;
    if (!p?.pos || !host?.isConnected || !document.querySelector('.game-root')) return toast('Load a game first');
    if (p.dead || s.cb.isGodMode()) return;
    on = true; scene = s; built = { key: '', me: [0, 0] }; yaw = (p.facingDeg ?? 90) * RAD; tilt = 0; last = performance.now();
    try {
      if (!gl) try { start(); } catch (e) { gl = null; throw e; }
      host.append(canvas, tags);
      s.moveInput = function () { // forward is where you look
        const [x, y] = Object.getPrototypeOf(this).moveInput.call(this), n = Math.hypot(x, y);
        return n ? [(Math.cos(yaw) * y + Math.sin(yaw) * x) / n, (Math.sin(yaw) * y - Math.cos(yaw) * x) / n] : [0, 0];
      };
      s.cameras.main.setAlpha(0); // the view from above isn't drawn meanwhile, but its fades still run: travel and sleep wait for them
      s.viewRect = function () { // the game only keeps people up to date where it thinks you look
        const [x, y] = middle(this.world.player), far = 75 * PX;
        return this.viewScratch.setTo(x * PX - far, (this.world.gridSize[1] - y) * PX - far, far * 2, far * 2);
      };
      const step = now => { loop = requestAnimationFrame(step); try { draw(now); } catch (e) { stop(e); } };
      loop = requestAnimationFrame(step);
      if (quiet !== true) toast(opt.told ? `First person. ${keyOf('v')} goes back.` : `First person. Drag the mouse or hold Q and E to look around, and click people and things as always. ${keyOf('v')} goes back.`);
      opt.told = true;
    } catch (e) { stop(e); }
  }
  setInterval(() => { // after another save, or once you're done in God Mode: the view you had
    const p = again && S.world?.player, s = p && window.__vivScene;
    if (p?.pos && !p.dead && s?.game?.canvas?.isConnected && s.views?.size && s.cb && !s.cb.isGodMode()) toggle(true);
  }, 800);
  const typing = e => e.target.matches?.('input,textarea,select,[contenteditable]');
  window.addEventListener('keydown', e => {
    if (typing(e) || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key.toLowerCase() === 'v') { if (!e.repeat && !document.querySelector('.modal-backdrop,.modal')) toggle(); return; }
    if (!on || !['KeyQ', 'KeyE', 'ArrowLeft', 'ArrowRight'].includes(e.code)) return;
    e.preventDefault(); e.stopImmediatePropagation(); // left and right turn you here
    held.add(e.code);
  }, true);
  window.addEventListener('keyup', e => held.delete(e.code), true);
  window.addEventListener('blur', () => held.clear());

  /** Where someone's head is on the screen, or null if you can't see them. */
  const spot = e => { const i = on && items.find(i => i.e === e), p = i && project(cam, ...i.at, (i.head ?? .2) + .1), box = i && canvas.getBoundingClientRect(); return p && p.deep > .3 && !hidden(i.at, e) ? [box.x + p.x, box.y + p.y] : null; };
  window.__firstPerson = { toggle, spot, row, edges, crosses, fold, gather, get on() { return on; }, get turn() { return yaw / RAD - 90; } };
  tab('First person', () => [
    el('p', { textContent: 'See the world through your own eyes. Everything works as it does from above: walk, talk, click people and things, or type what you do.' }),
    el('div', { className: 'mm-row' }, el('button', { textContent: on ? 'Back to the normal view' : '👁 Look through your own eyes', onclick: () => { menu(); toggle(); } })),
    el('p', { className: 'mm-dim', textContent: `Key: ${keyOf('v')}. W and S walk forward and back, A and D step aside, Q and E or the left and right arrows turn you, and dragging the mouse looks around.` }),
    check(opt, 'turn', 'Look where you are going when you walk by yourself (after a click, or when you follow someone)'),
    check(opt, 'names', 'Show the names of people near you'),
    el('label', { className: 'mm-pick' }, 'How wide you see', el('input', { type: 'range', min: 45, max: 90, step: 5, value: opt.fov, oninput: e => { opt.fov = Number(e.target.value); } })),
  ]);
})();
