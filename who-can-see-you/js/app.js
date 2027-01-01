import { walk } from './walk.js';
import { drawCut, drawPair } from './figures.js';

const $ = id => document.getElementById(id), all = q => [...document.querySelectorAll(q)], get = async f => { const r = await fetch(f); if (!r.ok) throw new Error(f); return r.json(); };
const pct = v => Math.round(100 * v) + '%', calm = matchMedia('(prefers-reduced-motion:reduce)').matches, page = await get('data/page.json');

// ------------------------------------------------------------------ the twelve streets at the top
const files = new Map(), load = id => files.get(id) ?? files.set(id, get(`data/street-${id}.json`)).get(id), top = walk($('stage'), page); let nr = 0;
if (!top.stage) document.querySelector('#stage header p').textContent = 'This browser cannot draw the street in 3D, so the picture stands still. The counts still work.';
async function open(i, start) {
  nr = (i + page.streets.length) % page.streets.length; $('next').disabled = true; const D = await load(page.streets[nr].id); $('next').disabled = false; $('nr').textContent = `Street ${nr + 1} of ${page.streets.length}.`;
  top.show(D, { start, label: `Drawing of a street with ${page.streets[nr].kind === 'houses' ? 'houses' : 'taller buildings'} and trees, street ${nr + 1} of ${page.streets.length}. Lines run from every window that can see the person on the sidewalk.` });
  setTimeout(() => load(page.streets[(nr + 1) % page.streets.length].id), 1500);
}
$('next').onclick = () => open(nr + 1);
all('[data-go]').forEach(b => b.onclick = () => { top.setMode(b.dataset.go); $('stage').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); });

// ------------------------------------------------------------------ the drawings below
const share = (key, i) => page.eyes[key][i + 1] / page.eyes[key][0];
function cut(i) { drawCut($('section'), i, page.arms); for (const [f, n, key] of [['f-gr', 'n-gr', 'ground floor'], ['f-up', 'n-up', 'second floor and up']]) { $(f).style.setProperty('--w', 100 * share(key, i)); $(n).textContent = pct(share(key, i)); } }
all('input[name=cut]').forEach(b => b.onchange = () => cut(+b.value)); cut(+(document.querySelector('input[name=cut]:checked')?.value ?? 0)); drawPair($('pair'));

// ------------------------------------------------------------------ the map at the end, read when it comes near
const own = $('own'), near = (el, f) => new IntersectionObserver((e, me) => { if (e.some(v => v.isIntersecting)) { me.disconnect(); f(); } }, { rootMargin: '900px' }).observe(el); let panel = null, places = null;
const ground = () => places ??= get('data/four/places.json'), last = () => panel ??= Promise.all([import('./own.js'), ground()]).then(([m, P]) => m.start(own, $('stage'), page, P)).then(v => window.page.own = v).catch(err => { console.error(err); own.classList.add('gone'); });
near(own, last); near($('hoods'), () => Promise.all([import('./hoods.js'), ground()]).then(([m, P]) => window.page.hoods = m.drawHoods($('hoods'), P, async n => { const v = await last(); own.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); v?.visit(n); })).catch(err => { console.error(err); $('hoods').hidden = true; }));

window.page = { get S() { return top.S; }, get stage() { return top.stage; }, put: top.put, setMode: top.setMode, setView: top.setView, open, toggle: top.toggle, get state() { return top.state; } };
await open(0, 28); if (top.stage && !calm) top.go(50, 5.5);
