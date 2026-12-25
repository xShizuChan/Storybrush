// Light that follows the real shape. The game only tilts the outer rim of a picture for its lights, so everything stays a flat card.
// Here every part swells by itself (a head, an arm, a barrel), worked out from the picture alone: no model, no download.
// The installer lets the game ask window.__relief before it makes such a light map, and __bakeName keeps ours apart from the game's saved ones.
(() => {
  const SEAM = .015; // how far a drawn line pulls the surface down, 1 = as far as the outline
  const WAY = 'r1'; // change this when the maps change, so old saved ones aren't used
  const opt = window.__modMenu.options({ relief: true });
  /** The slopes of a picture. d: its dots (RGBA). fine: dots of the small copy it's worked out on. */
  function slopes(d, w, h, fine) {
    const S = Math.max(1, Math.ceil(Math.max(w, h) / fine)), W = Math.ceil(w / S), H = Math.ceil(h / S), N = W * H, C = new Float32Array(N * 3), A = new Float32Array(N);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, a = d[i + 3]; if (!a) continue;
      const j = (y / S | 0) * W + (x / S | 0), c = j * 3; A[j] += a; C[c] += d[i] * a; C[c + 1] += d[i + 1] * a; C[c + 2] += d[i + 2] * a;
    }
    for (let j = 0; j < N; j++) if (A[j]) { for (let c = 0; c < 3; c++) C[j * 3 + c] /= A[j] * 255; A[j] /= 255 * S * S; }
    // How well two neighbors hold together: hardly across a drawn line or another color, so an arm in front of a coat is round by itself.
    const solid = j => A[j] > .3, hold = (i, j) => .08 + .92 * Math.exp(-40 * ((C[i * 3] - C[j * 3]) ** 2 + (C[i * 3 + 1] - C[j * 3 + 1]) ** 2 + (C[i * 3 + 2] - C[j * 3 + 2]) ** 2));
    const R = new Float32Array(N), D = new Float32Array(N), K = new Float32Array(N), Z = new Float32Array(N), todo = [[], []];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const j = y * W + x; if (!solid(j)) continue;
      todo[x + y & 1].push(j);
      if (x + 1 < W && solid(j + 1)) { const a = R[j] = hold(j, j + 1), s = (1 - a) * SEAM; K[j] += s; K[j + 1] += s; } else K[j]++;
      if (y + 1 < H && solid(j + W)) { const a = D[j] = hold(j, j + W), s = (1 - a) * SEAM; K[j] += s; K[j + W] += s; } else K[j]++;
      if (!x || !solid(j - 1)) K[j]++;
      if (!y || !solid(j - W)) K[j]++;
    }
    // A skin held at the outline and blown up from below.
    for (let turn = Math.round(Math.max(W, H) * .7) * 2; turn--;) for (const j of todo[turn & 1]) {
      const r = R[j], l = j % W ? R[j - 1] : 0, b = D[j], u = j >= W ? D[j - W] : 0;
      Z[j] += 1.85 * ((1 + r * Z[j + 1 < N ? j + 1 : j] + l * Z[j ? j - 1 : 0] + b * Z[j + W < N ? j + W : j] + u * Z[j >= W ? j - W : j]) / (r + l + b + u + K[j] + .002) - Z[j]);
    }
    for (let j = 0; j < N; j++) Z[j] = Math.sqrt(2 * Math.max(0, Z[j]));
    const X = new Float32Array(N), Y = new Float32Array(N), at = (x, y) => Z[Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      X[y * W + x] = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) / 8;
      Y[y * W + x] = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) / 8;
    }
    return { X, Y, W, H, S };
  }
  /** Picture -> light map, as the game keeps them: red to the right, green up, blue toward you. detail: how much light and dark spots count as bumps. */
  function map(d, w, h, { fine = 128, detail = .5, steep = 1 } = {}) {
    const { X, Y, W, H, S } = slopes(d, w, h, fine), out = new Uint8ClampedArray(w * h * 4), lum = new Float32Array(w * h);
    if (detail) for (let i = 0, p = 0; i < lum.length; i++, p += 4) lum[i] = (d[p] * .299 + d[p + 1] * .587 + d[p + 2] * .114) * d[p + 3] / 65025 * detail;
    for (let y = 0, p = 0; y < h; y++) {
      const v = Math.max(0, Math.min(H - 1, (y + .5) / S - .5)), y0 = v | 0, y1 = Math.min(H - 1, y0 + 1), fy = v - y0;
      for (let x = 0; x < w; x++, p += 4) {
        const u = Math.max(0, Math.min(W - 1, (x + .5) / S - .5)), x0 = u | 0, x1 = Math.min(W - 1, x0 + 1), fx = u - x0, i = y * w + x;
        let gx = 0, gy = 0;
        if (d[p + 3] > 50) {
          const a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, e = fx * fy, j = y0 * W, k = y1 * W;
          gx = (X[j + x0] * a + X[j + x1] * b + X[k + x0] * c + X[k + x1] * e) * steep; gy = (Y[j + x0] * a + Y[j + x1] * b + Y[k + x0] * c + Y[k + x1] * e) * steep;
          if (detail && x && y && x < w - 1 && y < h - 1) { gx += (lum[i + 1] - lum[i - 1]) * 4; gy += (lum[i + w] - lum[i - w]) * 4; }
        }
        const n = 127.5 / Math.sqrt(gx * gx + gy * gy + 1);
        out[p] = 127.5 - gx * n; out[p + 1] = 127.5 + gy * n; out[p + 2] = 127.5 + n; out[p + 3] = 255;
      }
    }
    return out;
  }
  /** Asked by the game. Things: one picture. People: a sheet of cells, two at a time so the game doesn't stutter; null once the scene is gone. */
  window.__relief = window.__sceneImages.guard((img, cw, ch, alive) => { // if it fails, the game makes its own
    if (!opt.relief) return;
    const w = img.width, h = img.height, canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = canvas.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const bake = (x, y, w, h, how) => g.putImageData(new ImageData(map(g.getImageData(x, y, w, h).data, w, h, how), w, h), x, y);
    if (!cw) { bake(0, 0, w, h); return canvas; }
    return (async () => {
      for (let y = 0; y + ch <= h; y += ch) {
        for (let x = 0; x + cw <= w; x += cw) {
          bake(x, y, cw, ch, { fine: 64, detail: 0, steep: 2 }); // the game halves the slopes of people
          if (x / cw & 1) await new Promise(r => setTimeout(r));
        }
        if (!alive()) return null;
      }
      return canvas;
    })();
  });
  window.__bakeName = (name, what) => opt.relief && /^(sprite|char sheet) normal$/.test(what) ? name.replace(/(\.\w+)$/, `.${WAY}$1`) : name;
  window.__light = { opt, map };
})();
