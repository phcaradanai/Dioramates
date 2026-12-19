import { describe, expect, it } from 'vitest';
import { Ledger, newSave } from '../src/core/economy.ts';
import { loadContent } from './helpers.ts';

const eco = loadContent().economy;
const minute = 60_000;
const hour = 60 * minute;
const eff = eco.passive.offlineEfficiency;

describe('offline clock integrity (R01)', () => {
  it('credits a sub-minute absence instead of forfeiting 30–60 s gaps', () => {
    const state = newSave(0);
    const ledger = new Ledger(eco, state);
    const rate = 24;
    const off = ledger.reconcileOffline(45_000, rate);
    expect(off.minutes).toBeCloseTo(0.75, 6);
    expect(off.points).toBe(Math.floor(0.75 * rate * eff));
    expect(off.points).toBeGreaterThan(0);
    expect(state.points).toBe(off.points);
    expect(state.lifetime).toBe(off.points);
    expect(state.lastSeen).toBe(45_000);
  });

  it('keeps the future watermark when the clock steps backwards, so no offline grant repeats', () => {
    const state = newSave(0);
    const ledger = new Ledger(eco, state);
    const rate = 24;
    const capPoints = Math.floor(eco.passive.offlineCapHours * 60 * rate * eff);
    expect(ledger.reconcileOffline(12 * hour, rate).points).toBe(capPoints);
    expect(state.points).toBe(capPoints);
    expect(state.lastSeen).toBe(12 * hour);
    // OS clock steps back to the epoch: a normal tick and an offline reconciliation must not lower the anchor.
    ledger.tick(1, [], 0);
    expect(state.lastSeen).toBe(12 * hour);
    const rolledBack = ledger.reconcileOffline(0, rate);
    expect(rolledBack).toEqual({ minutes: 0, points: 0, clockRollbackSeconds: 12 * 3600 });
    expect(ledger.reconcileOffline(300_000, rate).clockRollbackSeconds).toBe(12 * 3600 - 300);
    expect(state.lastSeen).toBe(12 * hour);
    // Moving the clock forward to the same instant again grants nothing.
    expect(ledger.reconcileOffline(12 * hour, rate)).toEqual({ minutes: 0, points: 0 });
    expect(ledger.reconcileOffline(12 * hour, rate).clockRollbackSeconds).toBeUndefined();
    expect(state.points).toBe(capPoints);
    // Time genuinely earned after the watermark is still credited exactly once.
    const later = ledger.reconcileOffline(12 * hour + minute, rate);
    expect(later.minutes).toBeCloseTo(1, 6);
    expect(later.points).toBe(Math.floor(rate * eff));
    expect(state.points).toBe(capPoints + later.points);
    expect(ledger.reconcileOffline(12 * hour + minute, rate).points).toBe(0);
  });

  it('credits a 1.2 s suspension once and reports no rollback while time is forward', () => {
    const state = newSave(0); const ledger = new Ledger(eco, state); const rate = 24;
    const off = ledger.reconcileOffline(1200, rate);
    expect(off.minutes).toBeCloseTo(0.02, 6); expect(off.points).toBe(Math.floor(0.02 * rate * eff)); expect(off.clockRollbackSeconds).toBeUndefined(); expect(state.lastSeen).toBe(1200);
    expect(ledger.reconcileOffline(1200, rate).points).toBe(0);
  });

  it('a normal tick still advances lastSeen while time moves forward', () => {
    const state = newSave(0);
    const ledger = new Ledger(eco, state);
    ledger.tick(1, [], 1000);
    expect(state.lastSeen).toBe(1000);
    ledger.tick(1, [], 2000);
    expect(state.lastSeen).toBe(2000);
  });
});
