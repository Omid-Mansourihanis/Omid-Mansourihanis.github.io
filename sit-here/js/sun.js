/* The sun over New York: NOAA's formulas on the city's own clock. Azimuth from true north, elevation with refraction. */
export const YEAR = 2027, LAT = 40.73, LON = -73.94, JULY = 202, JANUARY = 21;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const nth = (m, n) => { const d = new Date(Date.UTC(YEAR, m, 1)).getUTCDay(); return 1 + (7 - d) % 7 + 7 * (n - 1); };
const DST = [Date.UTC(YEAR, 2, nth(2, 2)), Date.UTC(YEAR, 10, nth(10, 1))];
const day = d => Date.UTC(YEAR, 0, d), RAD = Math.PI / 180;

export function sun(d, minute) {
  const t0 = day(d), off = t0 >= DST[0] && t0 < DST[1] ? 240 : 300, r = RAD;
  const T = ((t0 + (minute + off) * 60000) / 86400000 + 2440587.5 - 2451545) / 36525;
  const L = (280.46646 + T * (36000.76983 + T * .0003032)) % 360, M = 357.52911 + T * (35999.05029 - .0001537 * T), e = .016708634 - T * .000042037;
  const C = Math.sin(M * r) * (1.914602 - T * .004817) + Math.sin(2 * M * r) * (.019993 - .000101 * T) + Math.sin(3 * M * r) * .000289;
  const om = 125.04 - 1934.136 * T, lam = L + C - .00569 - .00478 * Math.sin(om * r);
  const ob = 23.439291 - .0130042 * T + .00256 * Math.cos(om * r), dec = Math.asin(Math.sin(ob * r) * Math.sin(lam * r));
  const y = Math.tan(ob * r / 2) ** 2;
  const eq = 4 / r * (y * Math.sin(2 * L * r) - 2 * e * Math.sin(M * r) + 4 * e * y * Math.sin(M * r) * Math.cos(2 * L * r) - .5 * y * y * Math.sin(4 * L * r) - 1.25 * e * e * Math.sin(2 * M * r));
  const ha = (((minute + off + eq + 4 * LON) % 1440 + 1440) % 1440 / 4 - 180) * r, la = LAT * r;
  const se = Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha);
  let el = Math.asin(se) / r;
  const az = (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) / r + 180) % 360;
  const h = el, t = Math.tan(h * r);                      // refraction in seconds of arc: NOAA's three ranges
  el += (h > 4.5 ? 58.1 / t - .07 / t ** 3 : h > -.575 ? 1735 + h * (-518.2 + h * (103.4 + h * (-12.79 + h * .711))) : -20.774 / t) / 3600;
  return {az, el};
}
/* 840 -> "2:00 PM"; short: "2 PM" on the hour */
export function clock(m, short) {
  m = Math.round(m); const h = Math.floor(m / 60) % 24, q = m % 60;
  return (h % 12 || 12) + (short && !q ? '' : ':' + String(q).padStart(2, '0')) + (h < 12 ? ' AM' : ' PM');
}
export const dayName = d => { const t = new Date(day(d)); return t.getUTCDate() + ' ' + MONTHS[t.getUTCMonth()]; };
export const TIMES = Array.from({length: 97}, (_, k) => 300 + 10 * k);            // 5 AM to 9 PM, every 10 minutes
