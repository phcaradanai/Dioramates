/**
 * Environment event bus (P03 contract). Producers (rain, feet, leaves, creatures) `push` small numeric events;
 * the world drains them once per update into a handler table built at start-up. A fixed struct-of-arrays ring:
 * no allocation per event, no closure per event, synchronous, in push order.
 *
 * Event payload (all numbers):
 *   x, y, z  world position
 *   a, b     type-specific scalars (see `EnvEvent`)
 *   source   small integer id of the producer (agent index, prop index, surface kind id, ...); -1 = none
 *
 * Overflow drops the OLDEST event (the newest state matters) and counts it in `dropped`.
 * Events are transient: nothing here is ever saved.
 */

export const EnvEvent = {
  /** rain/snow particle struck a surface: a = intensity 0..1, b = surface kind id */
  rainImpact: 0,
  /** a foot touched the ground: a = intensity 0..1, b = carried water 0..1, source = agent index */
  footfall: 1,
  /** a body landed after a hop: a = intensity 0..1, b = carried water 0..1, source = agent index */
  land: 2,
  /** body pushed through a plant: a = bend strength 0..1, b = radius (m), source = agent index */
  bodyBrush: 3,
  /** creature shook itself: a = strength 0..1, b = wet/snow mass 0..1, source = agent index */
  shake: 4,
  /** leaf or petal touched down: a = kind id, b = 1 when on water, source = prop index */
  leafLand: 5,
  /** snow fell off a canopy, roof or body: a = mass 0..1, source = prop or agent index */
  snowRelease: 6,
  /** water disturbance: a = radius (m), b = power 0..1 */
  ripple: 7,
  /** drop falling from an anchor: a = size 0..1, source = anchor id */
  drip: 8,
  /** snow puffed off a moving coat: a = mass shed this puff, b = render response strength, source = agent index */
  powder: 9,
  /** litter actually lifted off the ground by a gust: a = amount lifted, at the raised launch position */
  litterLift: 10,
} as const;

export type EnvEventType = (typeof EnvEvent)[keyof typeof EnvEvent];
export const ENV_EVENT_TYPES = 11;

export type EnvEventHandler = (x: number, y: number, z: number, a: number, b: number, source: number) => void;
/** One optional handler per event type, indexed by `EnvEvent.*`. Build it once; `drain` never allocates. */
export type EnvHandlerTable = ReadonlyArray<EnvEventHandler | undefined>;

export const ENV_EVENT_CAPACITY = 256;

export class EnvEventBus {
  /** Events discarded because the ring was full (oldest first). Surfaced in diagnostics. */
  dropped = 0;
  private readonly type = new Uint8Array(ENV_EVENT_CAPACITY);
  private readonly source = new Int32Array(ENV_EVENT_CAPACITY);
  private readonly data = new Float32Array(ENV_EVENT_CAPACITY * 5);
  private head = 0;
  private count = 0;

  get length(): number {
    return this.count;
  }

  push(type: EnvEventType, x: number, y: number, z: number, a = 0, b = 0, source = -1): void {
    if (this.count === ENV_EVENT_CAPACITY) {
      this.head = (this.head + 1) % ENV_EVENT_CAPACITY;
      this.count--;
      this.dropped++;
    }
    const i = (this.head + this.count) % ENV_EVENT_CAPACITY;
    this.type[i] = type;
    this.source[i] = source;
    const o = i * 5;
    this.data[o] = x;
    this.data[o + 1] = y;
    this.data[o + 2] = z;
    this.data[o + 3] = a;
    this.data[o + 4] = b;
    this.count++;
  }

  /**
   * Deliver every queued event in push order, then empty the ring. A handler may push new events: they are queued
   * for the NEXT drain (so a handler can never loop the bus on itself).
   */
  drain(handlers: EnvHandlerTable): void {
    // pop before delivering: a push from inside a handler queues behind the events counted here, so it waits for the next drain
    for (let n = this.count; n > 0; n--) {
      const i = this.head;
      this.head = (i + 1) % ENV_EVENT_CAPACITY;
      this.count--;
      const h = handlers[this.type[i]];
      if (!h) continue;
      const o = i * 5;
      h(this.data[o], this.data[o + 1], this.data[o + 2], this.data[o + 3], this.data[o + 4], this.source[i]);
    }
  }

  clear(): void {
    this.head = 0;
    this.count = 0;
  }
}
