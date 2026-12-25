/* Reads the packed corners and does the arithmetic of the page. No drawing here.
   Lengths in metres in the Massachusetts state plane, counted from the point (x0, y0) of data/city.json. */
(function (root) {
  'use strict';
  const MPH = 0.44704, G = 9.80665, BRAKE = 0.7, HALF = 1.5, EYE = 2.4;
  const LA = root.LA = { MPH, G, BRAKE, HALF, EYE };

  /* data/corners.bin: head, one record of 61 bytes for each meeting, then the points of the two streets */
  LA.read = function (buf, city) {
    const v = new DataView(buf), n = v.getUint32(0, true), na = v.getUint32(4, true), size = v.getUint32(8, true);
    const D = {
      city, n, na, ox: new Float32Array(n), oy: new Float32Array(n), ap: new Uint16Array(n), street: new Uint16Array(n), cross: new Uint16Array(n),
      left: new Uint8Array(n), twoA: new Uint8Array(n), twoC: new Uint8Array(n), sign: new Uint8Array(n), town: new Uint8Array(n), limit: new Uint8Array(n),
      u: new Float32Array(n * 4), T: new Uint8Array(n * 25), low: new Uint32Array(n), at: new Uint32Array(n), nA: new Uint8Array(n), nC: new Uint8Array(n),
      first: new Uint32Array(na + 1)
    };
    let p = 16;
    for (let i = 0; i < n; i++, p += size) {
      D.ox[i] = v.getInt32(p, true) / 10; D.oy[i] = v.getInt32(p + 4, true) / 10;
      D.ap[i] = v.getUint16(p + 8, true); D.street[i] = v.getUint16(p + 10, true); D.cross[i] = v.getUint16(p + 12, true);
      const f = v.getUint8(p + 14);
      D.left[i] = f & 1; D.twoA[i] = f >> 1 & 1; D.twoC[i] = f >> 2 & 1; D.sign[i] = f >> 3 & 3; D.town[i] = f >> 5 & 3; D.limit[i] = v.getUint8(p + 15);
      for (let k = 0; k < 4; k++) D.u[i * 4 + k] = v.getInt16(p + 16 + k * 2, true) / 10000;
      for (let k = 0; k < 25; k++) D.T[i * 25 + k] = v.getUint8(p + 24 + k);
      D.low[i] = v.getUint32(p + 49, true); D.at[i] = v.getUint32(p + 53, true); D.nA[i] = v.getUint8(p + 57); D.nC[i] = v.getUint8(p + 58);
      D.first[D.ap[i] + 1] = i + 1;
    }
    for (let a = 1; a <= na; a++) if (!D.first[a]) D.first[a] = D.first[a - 1];
    D.pts = new Int16Array(buf.slice(16 + n * size));
    return D;
  };

  /* the two streets of a meeting, outwards from the junction, as [x, y, x, y, ...] around the junction */
  LA.leg = function (D, i, other) {
    const a = D.at[i] + (other ? D.nA[i] : 0), n = other ? D.nC[i] : D.nA[i], P = new Float64Array(n * 2);
    for (let k = 0; k < n * 2; k++) P[k] = D.pts[a * 2 + k] / 10;
    return P;
  };
  LA.length = function (P) { let s = 0; for (let k = 2; k < P.length; k += 2) s += Math.hypot(P[k] - P[k - 2], P[k + 1] - P[k - 1]); return s; };

  /* s metres out along a street, moved `off` metres to the right of traffic coming in; past its end it goes straight on */
  LA.place = function (P, s, ux, uy, off) {
    if (s < 0) return [P[0] + ux * s - uy * off, P[1] + uy * s + ux * off, -ux, -uy];
    for (let k = 2; k < P.length; k += 2) {
      const dx = P[k] - P[k - 2], dy = P[k + 1] - P[k - 1], d = Math.hypot(dx, dy);
      if ((s <= d || k + 2 >= P.length) && d > 0) return [P[k - 2] + dx * s / d - dy / d * off, P[k - 1] + dy * s / d + dx / d * off, -dx / d, -dy / d];
      s -= d;
    }
    return [P[0], P[1], -ux, -uy];
  };
  /* where the two paths cross, as distances from the junction along each street */
  LA.meet = function (ux, uy, cx, cy, oa, oc) {
    const bx = -cy * oc + uy * oa, by = cx * oc - ux * oa, w = ux * cy - uy * cx;
    return [(bx * cy - by * cx) / w, -(ux * by - uy * bx) / w];
  };

  /* seconds before the meeting point at which the driver must have seen the other to stop before it */
  LA.need = (mph, react) => react + mph * MPH / (2 * BRAKE * G);

  /* shortest sure sight time of every approach for one pair of speeds; Infinity where the street ended with the view still open */
  LA.times = function (D, iv, ic) {
    const out = new Float32Array(D.na).fill(Infinity), k = iv * 5 + ic;
    for (let i = 0; i < D.n; i++) if (!(D.low[i] >>> k & 1)) { const t = D.T[i * 25 + k] * D.city.step; if (t < out[D.ap[i]]) out[D.ap[i]] = t; }
    return out;
  };
  /* median counted with the lower limits as they are, like the notebook's */
  LA.median = function (D, iv, ic, keep) {
    const out = new Float32Array(D.na).fill(Infinity), k = iv * 5 + ic, t = [];
    for (let i = 0; i < D.n; i++) out[D.ap[i]] = Math.min(out[D.ap[i]], D.T[i * 25 + k] * D.city.step);
    for (let a = 0; a < D.na; a++) if (!keep || keep(a)) t.push(out[a]);
    t.sort((a, b) => a - b); const m = t.length >> 1; return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2;
  };
  /* share of approaches where a glance of g seconds takes longer than the spare time */
  LA.share = function (t, need, g, keep) {
    let n = 0, k = 0; for (let a = 0; a < t.length; a++) if (!keep || keep(a)) { n++; if (t[a] - need < g) k++; } return k / n;
  };

  /* one drive. see: seconds before the meeting point at which the driver has the other in view and the eyes on the road.
     Returns the time left (at steady speed) and the speed as functions of the clock, which starts `from` seconds before the point */
  LA.drive = function (mph, react, see) {
    const v = mph * MPH, a = BRAKE * G, tb = see - react, stop = v / a, short = v * v / (2 * a);
    const left = v * Math.max(0, tb), stops = left >= short - 1e-9;
    const last = tb <= 0 ? v : stops ? 0 : Math.sqrt(v * v - 2 * a * left);
    return {
      stops, gap: stops ? left - short : 0, last: last / MPH,          // metres to spare, or the speed (mph) at the point
      end: tb <= 0 ? 0 : (v - last) / a - tb,                          // clock when the car stands or reaches the point
      at(c) {                                    // c: clock, 0 when the other reaches the point; returns metres to the point and speed in mph
        const b = c + tb; if (tb <= 0 || b <= 0) return [-v * c, mph];
        const q = Math.min(b, stop); return [left - v * q + a * q * q / 2, (v - a * q) / MPH];
      }
    };
  };

  /* state plane (EPSG:26986, Lambert conic with two parallels) to degrees and back */
  const RAD = Math.PI / 180, AX = 6378137, FL = 1 / 298.257222101, EC = Math.sqrt(2 * FL - FL * FL);
  const mm = q => Math.cos(q) / Math.sqrt(1 - (EC * Math.sin(q)) ** 2), tt = q => Math.tan(Math.PI / 4 - q / 2) / ((1 - EC * Math.sin(q)) / (1 + EC * Math.sin(q))) ** (EC / 2);
  const Q1 = (41 + 43 / 60) * RAD, Q2 = (42 + 41 / 60) * RAD, N = (Math.log(mm(Q1)) - Math.log(mm(Q2))) / (Math.log(tt(Q1)) - Math.log(tt(Q2))), AF = AX * mm(Q1) / (N * tt(Q1) ** N), R0 = AF * tt(41 * RAD) ** N;
  LA.degrees = function (x, y) {
    const X = x - 200000, Y = R0 - (y - 750000), T = (Math.hypot(X, Y) / AF) ** (1 / N); let q = Math.PI / 2 - 2 * Math.atan(T);
    for (let k = 0; k < 6; k++) { const s = EC * Math.sin(q); q = Math.PI / 2 - 2 * Math.atan(T * ((1 - s) / (1 + s)) ** (EC / 2)); }
    return [q / RAD, Math.atan2(X, Y) / N / RAD - 71.5];
  };
  LA.plane = function (lat, lon) { const r = AF * tt(lat * RAD) ** N, a = N * (lon + 71.5) * RAD; return [200000 + r * Math.sin(a), 750000 + R0 - r * Math.cos(a)]; };

  /* data/km/<i>_<j>.bin: outlines and streets of one square kilometre, in metres around (cx, cy) */
  LA.cell = function (buf, i, j, cx, cy) {
    const v = new DataView(buf), nb = v.getUint16(0, true), nr = v.getUint16(2, true), dx = i * 1000 - cx, dy = j * 1000 - cy, B = [], S = []; let p = 4;
    const pts = n => { const P = new Float32Array(n * 2); for (let k = 0; k < n; k++, p += 4) { P[k * 2] = v.getInt16(p, true) / 10 + dx; P[k * 2 + 1] = v.getInt16(p + 2, true) / 10 + dy; } return P; };
    for (let k = 0; k < nb; k++) { const h = v.getUint8(p) / 2, style = v.getUint8(p + 1), n = v.getUint16(p + 2, true); p += 4; B.push({ h, style, P: pts(n) }); }
    for (let k = 0; k < nr; k++) { const c = v.getUint8(p), one = v.getUint8(p + 1), n = v.getUint16(p + 2, true); p += 4; S.push({ c, one, P: pts(n) }); }
    return { B, S };
  };
  if (typeof module !== 'undefined') module.exports = LA;
})(typeof window !== 'undefined' ? window : globalThis);
