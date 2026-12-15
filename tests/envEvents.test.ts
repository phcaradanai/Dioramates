import { describe, expect, it } from 'vitest';
import { ENV_EVENT_CAPACITY, ENV_EVENT_TYPES, EnvEvent, EnvEventBus, type EnvEventHandler } from '../src/core/envEvents.ts';

const table = (h: Partial<Record<number, EnvEventHandler>>): (EnvEventHandler | undefined)[] => Array.from({ length: ENV_EVENT_TYPES }, (_, i) => h[i]);

describe('EnvEventBus', () => {
  it('delivers events in push order with their payload and empties the ring', () => {
    const bus = new EnvEventBus();
    const seen: number[][] = [];
    const t = table({ [EnvEvent.footfall]: (x, y, z, a, b, s) => seen.push([1, x, y, z, a, b, s]), [EnvEvent.ripple]: (x, y, z, a, b, s) => seen.push([7, x, y, z, a, b, s]) });
    bus.push(EnvEvent.footfall, 1, 2, 3, 0.5, 0.25, 4);
    bus.push(EnvEvent.ripple, 5, 6, 7, 8, 9);
    bus.push(EnvEvent.drip, 0, 0, 0); // no handler registered: skipped, not an error
    bus.drain(t);
    expect(seen).toEqual([
      [1, 1, 2, 3, 0.5, 0.25, 4],
      [7, 5, 6, 7, 8, 9, -1],
    ]);
    expect(bus.length).toBe(0);
    bus.drain(t);
    expect(seen.length).toBe(2);
  });

  it('on overflow drops the oldest events, counts them, and keeps the newest in order', () => {
    const bus = new EnvEventBus();
    const got: number[] = [];
    const extra = 7;
    for (let i = 0; i < ENV_EVENT_CAPACITY + extra; i++) bus.push(EnvEvent.rainImpact, i, 0, 0);
    expect(bus.dropped).toBe(extra);
    expect(bus.length).toBe(ENV_EVENT_CAPACITY);
    bus.drain(table({ [EnvEvent.rainImpact]: (x) => got.push(x) }));
    expect(got.length).toBe(ENV_EVENT_CAPACITY);
    expect(got[0]).toBe(extra);
    expect(got[got.length - 1]).toBe(ENV_EVENT_CAPACITY + extra - 1);
  });

  it('keeps the event ids contiguous and dispatches the newest kind', () => {
    expect(EnvEvent.litterLift).toBe(ENV_EVENT_TYPES - 1);
    const bus = new EnvEventBus();
    const seen: number[][] = [];
    bus.push(EnvEvent.litterLift, 1, 2, 3, 0.5);
    bus.drain(table({ [EnvEvent.litterLift]: (x, y, z, a, b, s) => seen.push([x, y, z, a, b, s]) }));
    expect(seen).toEqual([[1, 2, 3, 0.5, 0, -1]]);
  });

  it('a handler that pushes waits for the next drain, even with a full ring', () => {
    const bus = new EnvEventBus();
    const got: number[] = [];
    const t = table({
      [EnvEvent.rainImpact]: (x) => {
        got.push(x);
        bus.push(EnvEvent.leafLand, x + 1000, 0, 0);
      },
      [EnvEvent.leafLand]: (x) => got.push(x),
    });
    for (let i = 0; i < ENV_EVENT_CAPACITY; i++) bus.push(EnvEvent.rainImpact, i, 0, 0);
    bus.drain(t);
    expect(got.length).toBe(ENV_EVENT_CAPACITY);
    expect(got.every((v, i) => v === i)).toBe(true);
    expect(bus.length).toBe(ENV_EVENT_CAPACITY);
    bus.drain(t);
    expect(got.slice(ENV_EVENT_CAPACITY).slice(0, 3)).toEqual([1000, 1001, 1002]);
  });
});
