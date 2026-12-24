// Position of the sun over New York City.
// NOAA solar calculator equations, for local clock time (daylight saving included).
// Azimuth is measured from true north, elevation includes refraction.

const YEAR = 2027;
const LATITUDE = 40.73;
const LONGITUDE = -73.94;
const JULY_21 = 202;       // day of the year
const JANUARY_21 = 21;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

// 5:00 AM to 9:00 PM in steps of 10 minutes, as minutes after midnight
const TIMES = [];
for (let m = 300; m <= 1260; m += 10) TIMES.push(m);

function toRad(degrees) { return degrees * Math.PI / 180; }
function toDeg(radians) { return radians * 180 / Math.PI; }

// date of the n-th Sunday of a month, for daylight saving time
function nthSunday(month, n) {
  const firstWeekday = new Date(Date.UTC(YEAR, month, 1)).getUTCDay();
  return 1 + (7 - firstWeekday) % 7 + 7 * (n - 1);
}
const DST_START = Date.UTC(YEAR, 2, nthSunday(2, 2));
const DST_END = Date.UTC(YEAR, 10, nthSunday(10, 1));

function sunPosition(dayOfYear, minute) {
  const midnight = Date.UTC(YEAR, 0, dayOfYear);
  const isDst = midnight >= DST_START && midnight < DST_END;
  const utcOffset = isDst ? 240 : 300;                    // minutes behind UTC

  // Julian century
  const T = ((midnight + (minute + utcOffset) * 60000) / 86400000 + 2440587.5 - 2451545) / 36525;

  const meanLong = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
  const meanAnom = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const ecc = 0.016708634 - T * 0.000042037;
  const center = Math.sin(toRad(meanAnom)) * (1.914602 - T * 0.004817)
    + Math.sin(toRad(2 * meanAnom)) * (0.019993 - 0.000101 * T)
    + Math.sin(toRad(3 * meanAnom)) * 0.000289;
  const omega = toRad(125.04 - 1934.136 * T);
  const appLong = meanLong + center - 0.00569 - 0.00478 * Math.sin(omega);
  const obliquity = 23.439291 - 0.0130042 * T + 0.00256 * Math.cos(omega);
  const declination = Math.asin(Math.sin(toRad(obliquity)) * Math.sin(toRad(appLong)));

  // equation of time, in minutes
  const y = Math.tan(toRad(obliquity) / 2) ** 2;
  const L = toRad(meanLong);
  const M = toRad(meanAnom);
  const eqTime = 4 * toDeg(y * Math.sin(2 * L) - 2 * ecc * Math.sin(M)
    + 4 * ecc * y * Math.sin(M) * Math.cos(2 * L)
    - 0.5 * y * y * Math.sin(4 * L) - 1.25 * ecc * ecc * Math.sin(2 * M));

  const solarTime = ((minute + utcOffset + eqTime + 4 * LONGITUDE) % 1440 + 1440) % 1440;
  const hourAngle = toRad(solarTime / 4 - 180);
  const lat = toRad(LATITUDE);

  const sinEl = Math.sin(lat) * Math.sin(declination)
    + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle);
  const trueEl = toDeg(Math.asin(sinEl));
  const azimuth = (toDeg(Math.atan2(Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(lat) - Math.tan(declination) * Math.cos(lat))) + 180) % 360;

  return { azimuth: azimuth, elevation: trueEl + refraction(trueEl) };
}

// atmospheric refraction in degrees (NOAA, three ranges)
function refraction(el) {
  const t = Math.tan(toRad(el));
  let seconds;
  if (el > 4.5) {
    seconds = 58.1 / t - 0.07 / t ** 3;
  } else if (el > -0.575) {
    seconds = 1735 + el * (-518.2 + el * (103.4 + el * (-12.79 + el * 0.711)));
  } else {
    seconds = -20.774 / t;
  }
  return seconds / 3600;
}

// 840 -> "2:00 PM"
function clockText(minute) {
  minute = Math.round(minute);
  const h = Math.floor(minute / 60) % 24;
  const m = String(minute % 60).padStart(2, '0');
  return (h % 12 || 12) + ':' + m + (h < 12 ? ' AM' : ' PM');
}

// 202 -> "21 July"
function dateText(dayOfYear) {
  const d = new Date(Date.UTC(YEAR, 0, dayOfYear));
  return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()];
}
