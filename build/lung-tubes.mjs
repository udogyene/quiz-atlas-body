// The airways and vessels in the lungs once more, from the shapes they were drawn with (keep-in.mjs):
//
//   FROM=<folder> npm run lung-tubes      then ONLY=organs npm run rig
//
// FROM has organs.json and inside-lungs.json as `npm run organs` and `npm run inside` write them, before `npm run
// untangle`; the lungs are where public/ has them now. It rewrites the bronchi, the windpipe and the lobes' lower corners in public/organs.json and
// what lies in the lungs in public/inside-lungs.json. (An `untangle` from now on does the same by itself.)
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readLayer } from './overlaps.mjs';
import { keepIn, smoothCorners, steadyWindpipe } from './keep-in.mjs';
import { put } from './follow.mjs';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public'), FROM = process.env.FROM, OUT = process.env.OUT || PUBLIC;
if (!FROM) throw new Error('FROM=<folder with organs.json and inside-lungs.json as they were built>');
let more = null;
for (const name of ['organs', 'inside-lungs']) {
  const file = path.join(PUBLIC, name + '.json'), rec = JSON.parse(readFileSync(file, 'utf8')), now = await readLayer(name), was = await readLayer(name, FROM);
  // (The closed heart's vessels have been made anew since, see closed-heart.mjs: those stay.)
  const own = now.filter((m) => name !== 'organs' || !/^pulmonary/.test(m.base));
  for (const m of own) { const o = was.find((x) => x.name === m.name); m.rest = o && o.pos.length === m.pos.length ? o.pos : m.pos; }
  const old = own.map((m) => m.pos);
  steadyWindpipe(own);
  if (name === 'organs') more = smoothCorners(own);
  else for (const m of own.filter((x) => / lobe$/.test(x.base) && !/segments/.test(x.base))) m.pos = Float32Array.from(m.pos, (x, i) => { const v = Math.floor(i / 3) * 3; if (i % 3 === 0) m.D = more(m.rest[v], m.rest[v + 1], m.rest[v + 2]); return x + m.D[i % 3]; });
  keepIn(own, (x) => console.log(name + x));
  own.forEach((m, i) => { if (m.pos !== old[i]) put(rec, rec[m.i + 1], m.pos); });
  writeFileSync(path.join(OUT, name + '.json'), '[' + rec.map((r) => JSON.stringify(r)).join(',\n') + ']\n');
}
