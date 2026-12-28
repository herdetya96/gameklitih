// writes the plan's streets for fit.py: node tools/peta/plan.mjs
import {roads, edges} from '../../src/plan.js';
import fs from 'node:fs';
fs.writeFileSync(new URL('plan.json', import.meta.url), JSON.stringify({edges: edges.filter(e => !e.road.alley).map(e => [e.a.x, e.a.z, e.b.x, e.b.z, e.road.name]), roads: roads.map(r => [r.v, r.c, r.a, r.b, r.w, !!r.alley, r.name])}));
