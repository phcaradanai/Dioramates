// Creates the V01 review-queue candidates (status "candidate"; approval stays a human action in the Studio).
import fs from 'node:fs';
import path from 'node:path';
import { createCandidate } from '../content-io.ts';
const ROOT = process.cwd();
const J = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'content', f), 'utf8'));
const png = (rel) => 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'reports', 'production', 'v01-visual', rel)).toString('base64');
const shots = { 'before-idle-460': png('before/01-idle-460x430.png'), 'after-idle-460': png('after/01-idle-460x430.png'), 'before-idle-900': png('before/01-idle-900x760.png') ?? '', 'after-idle-900': png('after/01-idle-900x760.png') };
const common = 'V01 Visual & Experience Recovery candidate (ADR 0054, BL-0039). Reversible; provisional art direction, agent visual review only. Human approval required. Evidence: reports/production/v01-visual/{before,after}.';
const out = [];
if (process.argv[2] !== 'soil-only') out.push(createCandidate({ title: 'V01 creature-first Forest Glade composition', kind: 'scene', createdBy: 'agent (feat/v01-visual-recovery)', notes: `${common} Owner sakura seated on the back meadow tile at 3.13 m (uniform 0.92), bush under it dropped, repeated mushroom/rock clusters thinned; Secret Garden parked byte-identical as an alternative layout.`, sections: { scene: J('scenes/forest-glade.json') }, screenshots: shots }));
if (process.argv[2] !== 'soil-only') out.push(createCandidate({ title: 'V01 soft day grade (creatures exempt)', kind: 'environment', createdBy: 'agent (feat/v01-visual-recovery)', notes: `${common} environment.dayGrade strength 0.20, warm tint; creature materials skip it. Strength 0 restores the previous look exactly.`, sections: { environment: J('environment.json') }, screenshots: { 'before-idle-460': shots['before-idle-460'], 'after-idle-460': shots['after-idle-460'] } }));
if (process.argv[2] !== 'soil-only') out.push(createCandidate({ title: 'V01 open lawn (grass density)', kind: 'tiles', createdBy: 'agent (feat/v01-visual-recovery)', notes: `${common} tiles.scatter.grassPerCell 3.2 -> 2.2 and clumping.grass.floor 0.45 -> 0.28 (global, all habitats).`, sections: { tiles: J('tiles.json') }, screenshots: { 'before-idle-460': shots['before-idle-460'], 'after-idle-460': shots['after-idle-460'] } }));
out.push(createCandidate({ title: 'V01 softer tile edges (soil palette)', kind: 'palette', createdBy: 'agent (feat/v01-visual-recovery)', notes: `${common} palette soil #CC9B70 -> #D2AA88, soil_dark #A97856 -> #B38C6D; affects every habitat tile body.`, sections: { palette: J('palette.json') }, screenshots: { 'before-idle-900': shots['before-idle-900'], 'after-idle-900': shots['after-idle-900'] } }));
console.log(JSON.stringify(out.map((r) => (r.error ? r : { id: r.id, status: r.status })), null, 1));
