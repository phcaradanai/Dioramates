/**
 * Behaviour brain (Bible 05): needs-driven utility AI + a tiny step interpreter.
 * Pure logic. Everything it does to the world goes through BrainHost, which the runtime agent
 * implements (and tests mock), so behaviour data can be authored and verified without rendering.
 */
import type { BehaviorDocT, StepT } from './schema.ts';
import { Rng, clamp } from './rng.ts';

export type Mode = 'active' | 'rest' | 'sleep' | 'play';
export interface Needs {
  energy: number;
  curiosity: number;
  joy: number;
}
type GotoStep = Extract<StepT, { do: 'goto' }>;
type FaceTarget = Extract<StepT, { do: 'face' }>['target'];

export interface BrainHost {
  /** Start moving; false if no valid destination exists. */
  goto(step: GotoStep): boolean;
  moving(): boolean;
  face(target: FaceTarget): void;
  turning(): boolean;
  /** Play a one-shot clip; returns its duration in seconds (0 = unknown clip). */
  playClip(name: string): number;
  clipDone(): boolean;
  idle(kind: 'look' | 'still' | 'rest' | 'sleep'): void;
  emote(kind: string): void;
  special(name: string, duration?: number): number;
  stop(): void;
  isNight(): boolean;
}

interface Frame {
  steps: StepT[];
  i: number;
}

interface Running {
  kind: 'behavior' | 'reaction';
  id: string;
  mode: Mode;
  priority: number;
  stack: Frame[];
  step: StepT | null;
  wait: number;
  elapsed: number;
  loopsLeft: number;
  started: number;
}

export interface ScoreRow {
  id: string;
  label: string;
  score: number;
  p: number;
  available: boolean;
  reason?: string;
}

export interface BrainLogEntry {
  t: number;
  text: string;
}

const GOTO_TIMEOUT = 25;

export class Brain {
  def: BehaviorDocT;
  needs: Needs;
  current: Running | null = null;
  private resume: Running | null = null;
  cooldowns = new Map<string, number>();
  reactionCooldowns = new Map<string, number>();
  history: string[] = [];
  /** Individual lean per behaviour id (personality, continuation 17). Empty = the authored weights unchanged. */
  bias: Record<string, number> = {};
  /** This body form's flourish (behavior.signatures[family].steps); a `signature` step plays it, or its `else`. */
  signature: StepT[] | null = null;
  sleeping = false;
  paused = false;
  time = 0;
  log: BrainLogEntry[] = [];
  private rng: Rng;
  private forced: string | null = null;
  /** quiet idle between behaviours (selection.idleGap) */
  private gapUntil = 0;
  onChange: (r: Running | null) => void = () => {};

  constructor(def: BehaviorDocT, seed = 7) {
    this.def = def;
    this.rng = new Rng(seed);
    this.needs = {
      energy: def.needs.energy?.start ?? 0.8,
      curiosity: def.needs.curiosity?.start ?? 0.5,
      joy: def.needs.joy?.start ?? 0.6,
    };
  }

  setDef(def: BehaviorDocT): void {
    this.def = def;
    if (this.current && this.current.kind === 'behavior' && !def.behaviors[this.current.id]) this.current = null;
  }

  private note(text: string): void {
    this.log.push({ t: this.time, text });
    if (this.log.length > 60) this.log.shift();
  }

  get mode(): Mode {
    if (this.sleeping) return 'sleep';
    const m = this.current?.mode ?? 'active';
    return m === 'sleep' ? 'rest' : m;
  }

  scoreAll(night: boolean): ScoreRow[] {
    const rows: ScoreRow[] = [];
    const n = this.needs;
    for (const [id, b] of Object.entries(this.def.behaviors)) {
      let reason: string | undefined;
      const cd = this.cooldowns.get(id) ?? -Infinity;
      if (cd > this.time) reason = `cooldown ${(cd - this.time).toFixed(0)}s`;
      const w = b.when;
      if (w) {
        if (w.minEnergy !== undefined && n.energy < w.minEnergy) reason ??= 'too tired';
        if (w.maxEnergy !== undefined && n.energy > w.maxEnergy) reason ??= 'not tired';
        if (w.minJoy !== undefined && n.joy < w.minJoy) reason ??= 'not happy enough';
        if (w.minCuriosity !== undefined && n.curiosity < w.minCuriosity) reason ??= 'not curious';
        if (w.night && !night) reason ??= 'night only';
        if (w.day && night) reason ??= 'day only';
      }
      const s = b.score;
      let score = s.base + (s.fatigue ?? 0) * (1 - n.energy) + (s.energy ?? 0) * n.energy + (s.curiosity ?? 0) * n.curiosity + (s.joy ?? 0) * n.joy;
      score += night ? (s.night ?? 0) : (s.day ?? 0);
      score *= b.weight * (this.bias[id] ?? 1);
      const recent = this.history.indexOf(id);
      if (recent >= 0) score *= 1 - this.def.selection.repeatPenalty * (1 - recent / Math.max(1, this.def.selection.historySize));
      rows.push({ id, label: b.label, score, p: 0, available: !reason, reason });
    }
    const T = Math.max(0.05, this.def.selection.temperature);
    const avail = rows.filter((r) => r.available);
    const max = Math.max(...avail.map((r) => r.score), 0);
    let sum = 0;
    for (const r of avail) {
      r.p = Math.exp((r.score - max) / T);
      sum += r.p;
    }
    for (const r of avail) r.p /= sum || 1;
    return rows;
  }

  /** Drop whatever it is doing and stay quiet for a while (a celebration calls the friends together). */
  interrupt(holdSeconds: number): void {
    this.current = null;
    this.resume = null;
    this.sleeping = false;
    this.gapUntil = this.time + holdSeconds;
  }

  force(id: string): void {
    if (!this.def.behaviors[id]) return;
    this.forced = id;
    this.current = null;
    this.resume = null;
    this.sleeping = false;
  }

  /** Hold off choosing the next behaviour for this long (Studio captures, tests). */
  holdOff(seconds: number): void {
    this.gapUntil = this.time + seconds;
  }

  prefersRest(threshold: number): boolean {
    return this.needs.energy < threshold || (this.bias.rest_in_shade ?? 1) > (this.bias.tail_chase ?? 1);
  }

  /** Queue a coda below the current stack. Interrupting or failing the action discards it too. */
  continueWith(steps: StepT[]): void {
    if (steps.length) this.current?.stack.unshift({ steps, i: 0 });
  }

  /** Player interaction. Returns true if the reaction started. */
  react(name: string, host: BrainHost): boolean {
    const r = this.def.reactions[name];
    if (!r) return false;
    if ((this.reactionCooldowns.get(name) ?? -Infinity) > this.time) return false;
    if (this.current?.kind === 'reaction' && this.current.priority >= r.priority) return false;
    this.reactionCooldowns.set(name, this.time + r.cooldown);
    const wasSleeping = this.sleeping;
    const steps = wasSleeping && r.sleeping ? r.sleeping : r.steps;
    if (wasSleeping && r.sleeping && this.current?.kind === 'behavior') this.resume = this.current;
    else this.resume = null;
    if (!(wasSleeping && r.sleeping)) {
      this.sleeping = false;
      if (this.current?.kind === 'behavior') this.cooldowns.set(this.current.id, this.time + 5);
    }
    host.stop();
    this.current = { kind: 'reaction', id: name, mode: wasSleeping && r.sleeping ? 'sleep' : 'active', priority: r.priority, stack: [{ steps, i: 0 }], step: null, wait: 0, elapsed: 0, loopsLeft: 0, started: this.time };
    const company = this.def.living?.company;
    if (!wasSleeping && name === 'pet' && company) {
      const quiet = this.prefersRest(company.tired);
      this.continueWith(quiet ? company.quietTouch : company.playfulTouch);
    }
    this.note(`reaction: ${name}${wasSleeping ? ' (asleep)' : ''}`);
    this.onChange(this.current);
    return true;
  }

  update(dt: number, host: BrainHost): void {
    this.time += dt;
    const night = host.isNight();
    // needs
    for (const k of ['energy', 'curiosity', 'joy'] as const) {
      const nd = this.def.needs[k];
      if (!nd) continue;
      let rate = nd[this.mode];
      if (night && this.mode !== 'sleep') rate += nd.night;
      this.needs[k] = clamp(this.needs[k] + (rate * dt) / 60, 0, 1);
    }
    if (this.paused) return;
    if (!this.current && (this.time >= this.gapUntil || this.forced)) this.select(night, host);
    if (this.current) this.run(dt, host);
  }

  private select(night: boolean, host: BrainHost): void {
    let id = this.forced;
    this.forced = null;
    if (!id) {
      const rows = this.scoreAll(night).filter((r) => r.available);
      if (!rows.length) {
        host.idle('look');
        return;
      }
      let r = this.rng.next();
      id = rows[rows.length - 1].id;
      for (const row of rows) {
        r -= row.p;
        if (r <= 0) {
          id = row.id;
          break;
        }
      }
    }
    const b = this.def.behaviors[id];
    this.current = { kind: 'behavior', id, mode: b.mode, priority: 0, stack: [{ steps: b.steps, i: 0 }], step: null, wait: 0, elapsed: 0, loopsLeft: 0, started: this.time };
    this.history.unshift(id);
    this.history.length = Math.min(this.history.length, this.def.selection.historySize);
    this.note(`behaviour: ${b.label}`);
    this.onChange(this.current);
  }

  private finish(host: BrainHost, aborted = false): void {
    const cur = this.current;
    if (!cur) return;
    if (cur.kind === 'behavior') {
      const b = this.def.behaviors[cur.id];
      if (b) this.cooldowns.set(cur.id, this.time + this.rng.range(b.cooldown[0], b.cooldown[1]) * (aborted ? 0.5 : 1));
      if (aborted) this.note(`  aborted ${cur.id}`);
      const [g0, g1] = this.def.selection.idleGap;
      this.gapUntil = this.time + this.rng.range(g0, g1);
    }
    this.sleeping = false;
    this.current = null;
    if (cur.kind === 'reaction' && this.resume) {
      this.current = this.resume;
      this.resume = null;
      if (this.current.step?.do === 'wait' && this.current.step.idle === 'sleep') {
        this.sleeping = true;
        host.idle('sleep');
      }
      this.note(`  resume ${this.current.id}`);
    } else host.idle('look');
    this.onChange(this.current);
  }

  private nextStep(): StepT | null {
    const cur = this.current!;
    while (cur.stack.length) {
      const top = cur.stack[cur.stack.length - 1];
      if (top.i < top.steps.length) return top.steps[top.i++];
      cur.stack.pop();
    }
    return null;
  }

  private run(dt: number, host: BrainHost): void {
    const cur = this.current!;
    for (let guard = 0; guard < 8; guard++) {
      if (!cur.step) {
        const step = this.nextStep();
        if (!step) {
          this.finish(host);
          return;
        }
        if (!this.begin(step, host)) {
          this.finish(host, true);
          return;
        }
        if (this.current !== cur) return;
      }
      cur.elapsed += dt;
      if (!this.tick(dt, host)) return; // step still running
      cur.step = null;
      dt = 0;
    }
  }

  /** Start a step. Returns false to abort the whole behaviour. */
  private begin(step: StepT, host: BrainHost): boolean {
    const cur = this.current!;
    cur.step = step;
    cur.elapsed = 0;
    switch (step.do) {
      case 'goto':
        this.sleeping = false;
        return host.goto(step);
      case 'face':
        host.face(step.target);
        return true;
      case 'anim': {
        const d = host.playClip(step.clip);
        cur.loopsLeft = (step.loops ?? 1) - 1;
        cur.wait = step.duration ?? d;
        return d > 0;
      }
      case 'wait':
        cur.wait = this.rng.range(step.min, step.max);
        host.idle(step.idle ?? 'look');
        this.sleeping = step.idle === 'sleep';
        return true;
      case 'emote':
        host.emote(step.kind);
        return true;
      case 'needs':
        if (step.energy) this.needs.energy = clamp(this.needs.energy + step.energy, 0, 1);
        if (step.curiosity) this.needs.curiosity = clamp(this.needs.curiosity + step.curiosity, 0, 1);
        if (step.joy) this.needs.joy = clamp(this.needs.joy + step.joy, 0, 1);
        return true;
      case 'chance':
        if (this.rng.chance(step.p)) cur.stack.push({ steps: step.then, i: 0 });
        return true;
      case 'pick':
        if (step.options.length) cur.stack.push({ steps: this.rng.pick(step.options), i: 0 });
        return true;
      case 'special':
        cur.wait = host.special(step.name, step.duration);
        return true;
      case 'signature': {
        const steps = this.signature ?? step.else;
        if (steps?.length) cur.stack.push({ steps, i: 0 });
        return true;
      }
    }
  }

  /** Advance the current step; true when finished. */
  private tick(_dt: number, host: BrainHost): boolean {
    const cur = this.current!;
    const step = cur.step!;
    switch (step.do) {
      case 'goto':
        if (cur.elapsed > GOTO_TIMEOUT) {
          host.stop();
          return true;
        }
        return !host.moving();
      case 'face':
        return !host.turning() || cur.elapsed > 2.5;
      case 'anim':
        if (step.duration !== undefined) return cur.elapsed >= cur.wait;
        if (host.clipDone()) {
          if (cur.loopsLeft > 0) {
            cur.loopsLeft--;
            host.playClip(step.clip);
            return false;
          }
          return true;
        }
        return cur.elapsed > cur.wait + 2;
      case 'wait': {
        const done = cur.elapsed >= cur.wait;
        if (done && step.idle === 'sleep') this.sleeping = false;
        return done;
      }
      case 'special':
        return cur.elapsed >= cur.wait;
      default:
        return true;
    }
  }
}
