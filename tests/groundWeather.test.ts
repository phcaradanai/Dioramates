import { describe, expect, it } from 'vitest';
import { CHANNEL, SurfaceState, type SurfaceCell } from '../src/core/surfaces.ts';
import { resolveTiles } from '../src/core/tiles.ts';
import { Weather } from '../src/core/weather.ts';
import { withTiles, type Placement } from './helpers.ts';

function fixture(placements: Partial<Placement>[], code = 's') {
  const content = withTiles(placements);
  const n = content.standards.tile.cellsPerSide;
  content.tiles.types.meadow.cells = Array(n).fill(code.repeat(n));
  return { content, tiles: resolveTiles(content).tiles };
}

const read = (s: SurfaceState, c: SurfaceCell, ch: keyof typeof CHANNEL) => s.data[c.index + CHANNEL[ch]];

/** Rain on every cell until the cell at (0,0) holds a puddle; the cell's basin is raised so a puddle can form anywhere. */
function rained(code: string) {
  const { content, tiles } = fixture([{}], code);
  const s = new SurfaceState(content, tiles);
  for (const c of s.cells) Object.assign(c, { basin: 0.6 });
  s.advance(90, 1, 0, 0, 0);
  return { s, cell: s.at(0, 0)! };
}

describe('puddle lifecycle', () => {
  it('forms in a low cell, persists after the rain stops, then dries gradually', () => {
    const { s, cell } = rained('s');
    const pooled = read(s, cell, 'water');
    expect(pooled).toBeGreaterThan(s.config.puddleThreshold);
    s.advance(20, 0, 0, 0, 0);
    expect(read(s, cell, 'water')).toBeGreaterThan(pooled * 0.8); // still standing 20 s after the last drop
    s.advance(60, 0, 0, 0, 0);
    const mid = read(s, cell, 'water');
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(pooled);
    s.advance(400, 0, 0, 0, 0);
    expect(read(s, cell, 'water')).toBe(0);
    expect(read(s, cell, 'wet')).toBe(0);
  });

  it('the surface film dries faster than the standing water, and a cell above the basin holds none', () => {
    const { s, cell } = rained('s');
    const wet0 = read(s, cell, 'wet'), water0 = read(s, cell, 'water');
    s.advance(25, 0, 0, 0, 0);
    expect(read(s, cell, 'wet') / wet0).toBeLessThan(read(s, cell, 'water') / water0);
    const high = fixture([{}], 's');
    const t = new SurfaceState(high.content, high.tiles);
    for (const c of t.cells) Object.assign(c, { basin: 0 });
    t.advance(90, 1, 0, 0, 0);
    expect(read(t, t.at(0, 0)!, 'water')).toBe(0);
  });

  it('porous soil holds its dampness longer than stone', () => {
    const soil = fixture([{}], 's'), stone = fixture([{}], 'p');
    const profiles = soil.content.environment.surfaces.profiles;
    expect(profiles.s.porosity).toBeGreaterThan(profiles.p.porosity);
    const a = new SurfaceState(soil.content, soil.tiles), b = new SurfaceState(stone.content, stone.tiles);
    for (const s of [a, b]) { s.seed('puddle', 0, 0, 0); s.data[s.at(0, 0)!.index + CHANNEL.wet] = 0.9; s.advance(1, 0, 0, 0, 0); }
    a.advance(10, 0, 0, 0, 0);
    b.advance(10, 0, 0, 0, 0);
    expect(read(a, a.at(0, 0)!, 'wet')).toBeGreaterThan(read(b, b.at(0, 0)!, 'wet'));
  });

  it('dries faster in warm air than in the cold', () => {
    const wet = (temperature: number) => {
      const { content, tiles } = fixture([{}]);
      const s = new SurfaceState(content, tiles);
      const c = s.at(0, 0)!;
      s.seed('puddle', 0, 0, 0); // wakes the simulation
      s.data[c.index + CHANNEL.wet] = 0.9;
      s.advance(10, 0, 0, 0, 0, temperature);
      return read(s, c, 'wet');
    };
    expect(wet(24)).toBeLessThan(wet(2));
  });
});

describe('footprints', () => {
  it('stamps nothing for an airborne foot or a foot on another level', () => {
    const { content, tiles } = fixture([{}]);
    const s = new SurfaceState(content, tiles);
    s.advance(30, 0, 1, 0, 0);
    const c = s.at(0, 0)!;
    const before = read(s, c, 'snow');
    const mid = s.contact(c, 0, 0, 0, 0.9, 0.07, 0, c.y + 0.4); // a jump apex, a platform foot or a mound foot
    expect(mid).toMatchObject({ splash: 0, powder: 0, leaves: 0, dust: 0, carry: 0 });
    expect(s.marks.filter(Boolean)).toHaveLength(0);
    expect(read(s, c, 'snow')).toBe(before);
    expect(read(s, c, 'deform')).toBe(0);
    s.contact(c, 0, 0, 0, 0.9, 0.07, 0, c.y);
    expect(s.marks.filter(Boolean)).toHaveLength(1);
  });

  it('does not bleed between vertically separated surfaces', () => {
    const { content, tiles } = fixture([{}, { x: 1, level: 1 }]);
    const s = new SurfaceState(content, tiles);
    const ground = s.at(0.2, 0.2)!, mound = s.at(2.2, 0.2)!;
    expect(mound.y).toBeGreaterThan(ground.y + s.config.layerBand);
    // a probe at the mound's height over the ground tile (or vice versa) belongs to no cell
    expect(s.at(0.2, 0.2, mound.y)).toBeUndefined();
    expect(s.at(2.2, 0.2, ground.y)).toBeUndefined();
    expect(s.at(2.2, 0.2, mound.y)).toBe(mound);
    s.advance(30, 0, 1, 0, 0);
    s.contact(mound, 2.2, 0.2, 0, 0.9, 0.07, 0, mound.y);
    expect(s.marks.filter(Boolean).every((m) => m.cell === mound)).toBe(true);
    expect(read(s, ground, 'deform')).toBe(0);
    expect(read(s, ground, 'snow')).toBeGreaterThan(0);
  });

  it('persists for at least 30 s of dry cold, then refills only while it snows and melts away when warm', () => {
    const { content, tiles } = fixture([{}]);
    const s = new SurfaceState(content, tiles);
    const c = s.at(0, 0)!;
    s.advance(30, 0, 1, 0, 0, -3);
    s.contact(c, 0.1, 0.1, 0, 0.9, 0.07, 0, c.y);
    const first = s.marks[0].alpha;
    s.advance(30, 0, 0, 0, 0, -3);
    expect(s.marks[0].alpha).toBe(first);
    expect(s.marks[0].radius).toBe(0.07);
    s.advance(10, 0, 1, 0, 0, -3);
    expect(s.marks[0].alpha).toBeLessThan(first);
    expect(s.marks[0].radius).toBeLessThan(0.07);
    s.advance(60, 0, 1, 0, 0, -3);
    expect(s.marks[0].alpha).toBe(0);
  });

  it('a thaw wets the ground it melts off and takes the footprints with it', () => {
    const { content, tiles } = fixture([{}]);
    const s = new SurfaceState(content, tiles);
    const c = s.at(0, 0)!;
    s.advance(30, 0, 1, 0, 0, -3);
    s.contact(c, 0.1, 0.1, 0, 0.9, 0.07, 0, c.y);
    const first = s.marks[0].alpha;
    s.advance(20, 0, 0, 0, 0, 10);
    expect(read(s, c, 'wet')).toBeGreaterThan(0);
    expect(s.marks[0].alpha).toBeLessThan(first);
    s.advance(200, 0, 0, 0, 0, 10);
    expect(read(s, c, 'snow')).toBe(0);
    expect(s.marks[0].alpha).toBe(0);
  });
});

describe('old surface saves', () => {
  it('load a version 1 snapshot written before the ground weather work, and write back the same shape', () => {
    const { content, tiles } = fixture([{}]);
    const n = content.standards.tile.cellsPerSide ** 2;
    const coverage = Array.from({ length: n }, (_, k) => k === 5 ? ['40', '20', 'c0', '00', '00', '00'] : ['00', '00', '00', '00', '00', '00']).flat().join('');
    const old = {
      version: 1 as const, cellsPerSide: content.standards.tile.cellsPerSide, tileSize: content.standards.tile.size,
      tiles: { t0: { type: 'meadow', coverage, marks: [['snow', 0.3, -0.2, 0.5, 0.06, 0.8], ['wet', -0.4, 0.4, 1, 0.05, 0.5]] } },
    };
    const s = new SurfaceState(content, tiles, JSON.parse(JSON.stringify(old)));
    const cell = s.cells.find((c) => c.canonicalIndex === 5)!;
    expect(read(s, cell, 'wet')).toBeGreaterThan(0.2);
    expect(read(s, cell, 'snow')).toBeGreaterThan(0.6);
    expect(s.marks.filter(Boolean).map((m) => m.kind).sort()).toEqual(['snow', 'wet']);
    const again = s.snapshot();
    expect(again.version).toBe(1);
    expect(again.tiles.t0.coverage).toBe(coverage);
    expect(again.tiles.t0.marks).toHaveLength(2);
    // and a save made now still loads into a state that runs the new weather
    const t = new SurfaceState(content, tiles, JSON.parse(JSON.stringify(again)));
    t.advance(5, 0, 0, 0, 0, 10);
    expect(t.summary().snow).toBeLessThan(s.summary().snow);
  });
});

describe('weather phases', () => {
  it('runs clear → rain → drying → clear, with the drying amount fading over the authored seconds', () => {
    const content = withTiles([{}]);
    const c = content.environment.weather;
    c.cycle = [{ season: 'summer', mode: 'clear', seconds: 10, intensity: 0 }];
    const w = new Weather(c);
    w.step(1);
    expect(w.phase).toBe('clear');
    expect(w.drying).toBe(0);
    w.setPreview('rain', 0.3);
    w.step(30);
    expect(w.phase).toBe('rain');
    expect(w.drying).toBe(1);
    const light = w.rain;
    w.setPreview('rain', 0.9);
    w.step(30);
    expect(w.phase).toBe('rain');
    expect(w.rain).toBeGreaterThan(light);
    w.setPreview('clear', 0);
    w.step(c.drying.seconds * 0.5 + 8); // intensity eases out, then drying runs
    expect(w.phase).toBe('drying');
    expect(w.drying).toBeGreaterThan(0);
    expect(w.drying).toBeLessThan(1);
    w.step(c.drying.seconds + 30);
    expect(w.phase).toBe('clear');
    expect(w.drying).toBe(0);
  });

  it('precipitates snow only when snow leads, and is colder in winter than summer', () => {
    const c = withTiles([{}]).environment.weather;
    const w = new Weather(c);
    w.setSeason('winter');
    w.setPreview('snow', 0.8);
    w.step(60);
    expect(w.precipType).toBe('snow');
    expect(w.phase).toBe('snow');
    const winter = w.temperature;
    w.setSeason('summer');
    w.step(100);
    expect(w.temperature).toBeGreaterThan(winter);
  });
});
