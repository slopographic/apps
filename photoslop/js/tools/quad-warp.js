/* PhotoSlop tools: the projective map behind Free Transform's Distort, Skew and Perspective (tools/transform-quad.js).
 * Pure: no DOM and no globals but these functions, so tests/node/photoslop-quad-warp.test.mjs loads it as it is.
 * A quad is four corners { x, y } in the order top-left, top-right, bottom-right, bottom-left. */
'use strict';

/** The 3 × 3 homography (row-major, h[8] = 1) that takes the four points `from` to the four points `to`, or null when
 *  three of them are on one line (no such map). Solved as 8 linear equations by Gaussian elimination. */
function homography(from, to) {
  const A = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i], u = to[i].x, v = to[i].y;
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-10) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k];
    }
  }
  return A.map((row, i) => row[8] / row[i]).concat([1]);
}
/** A point through the homography H. */
function mapPoint(H, x, y) {
  const z = H[6] * x + H[7] * y + H[8];
  return { x: (H[0] * x + H[1] * y + H[2]) / z, y: (H[3] * x + H[4] * y + H[5]) / z };
}
/** The four corners of the rectangle x, y, w, h as a quad. */
function rectQuad(x, y, w, h) { return [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]; }
/** True when the quad is a convex shape that turns one way (a corner dragged across the box makes a bow tie). */
function quadConvex(q) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
    const z = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(z) < 1e-9) return false;
    if (sign && Math.sign(z) !== sign) return false;
    sign = Math.sign(z);
  }
  return true;
}
/** Pixels src ({ data: RGBA, width, height }) drawn onto `quad` (in the result's pixel space) of a new w × h RGBA
 *  buffer. Each result pixel is read back through the inverse map with bilinear sampling on premultiplied colour, so
 *  the edges are soft and nothing dark bleeds in; outside the source reads transparent. Null when the quad is flat. */
function warpToQuad(src, quad, w, h) {
  const Hi = homography(quad, rectQuad(0, 0, src.width, src.height));
  if (!Hi) return null;
  const sw = src.width, sh = src.height, s = src.data, out = new Uint8ClampedArray(w * h * 4);
  const tap = (x, y, k) => (x < 0 || y < 0 || x >= sw || y >= sh ? 0 : s[(y * sw + x) * 4 + k]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = mapPoint(Hi, x + 0.5, y + 0.5), u = p.x - 0.5, v = p.y - 0.5;
      if (!(u > -1 && v > -1 && u < sw && v < sh)) continue;
      const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
      const wt = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
      const xs = [x0, x0 + 1, x0, x0 + 1], ys = [y0, y0, y0 + 1, y0 + 1];
      let a = 0, r = 0, g = 0, b = 0;
      for (let i = 0; i < 4; i++) {
        const al = tap(xs[i], ys[i], 3) * wt[i];
        if (!al) continue;
        a += al; r += tap(xs[i], ys[i], 0) * al; g += tap(xs[i], ys[i], 1) * al; b += tap(xs[i], ys[i], 2) * al;
      }
      if (!a) continue;
      const o = (y * w + x) * 4;
      out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; out[o + 3] = a;
    }
  }
  return { data: out, width: w, height: h };
}
