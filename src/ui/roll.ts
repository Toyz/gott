/** What a roll turns: how many rows there are, how high one is, and what hears of it. */
export interface Rolled {
  count(): number;
  row(): number;
  /** It moved: `at` is the row under the mark, with its fraction. */
  moved(at: number): void;
  /** It came to rest on a row. */
  rested(index: number): void;
  /** A row was clicked, not dragged. */
  clicked(y: number): void;
}

/** How long a thrown roll runs on, and how long one that is sent somewhere takes: time constants in ms. */
const THROWN = 325;
const SENT = 95;
const TURNED = 45;
/** How far a finger may wander and still be a click. */
const CLICK = 6;

const still = matchMedia("(prefers-reduced-motion: reduce)");

/** Rows that turn under a finger, a wheel or the keys, and always come to rest on one. */
export class Roll {
  at = 0;
  #goal = 0;
  #pace = SENT;
  #frame = 0;
  #last = 0;
  #wheel = 0;

  constructor(
    readonly host: HTMLElement,
    readonly of: Rolled,
  ) {}

  /** Listens until the function it gives back is called. */
  listen(): () => void {
    const off = new AbortController();
    const { signal } = off;
    this.host.addEventListener("pointerdown", (e) => this.#grab(e), { signal });
    this.host.addEventListener("wheel", (e) => this.#turn(e), { signal, passive: false });
    return () => {
      off.abort();
      cancelAnimationFrame(this.#frame);
      clearTimeout(this.#wheel);
    };
  }

  /** Where it is going, or is. */
  get goal(): number {
    return Math.round(this.#goal);
  }

  #held(at: number): number {
    return Math.min(Math.max(at, 0), Math.max(this.of.count() - 1, 0));
  }

  /** Sends it to a row. */
  to(index: number, pace = SENT): void {
    this.#goal = this.#held(index);
    this.#pace = pace;
    if (!this.#frame) this.#last = performance.now();
    cancelAnimationFrame(this.#frame);
    this.#frame = requestAnimationFrame((now) => this.#step(now));
  }

  /** Puts it on a row at once. */
  put(index: number): void {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.at = this.#goal = this.#held(index);
    this.of.moved(this.at);
  }

  #step(now: number): void {
    const past = Math.min(now - this.#last, 64);
    this.#last = now;
    const left = this.#goal - this.at;
    this.at = still.matches || Math.abs(left) < 0.012 ? this.#goal : this.at + left * (1 - Math.exp(-past / this.#pace));
    this.of.moved(this.at);
    if (this.at !== this.#goal) {
      this.#frame = requestAnimationFrame((n) => this.#step(n));
      return;
    }
    this.#frame = 0;
    if (Number.isInteger(this.at)) this.of.rested(this.at);
  }

  #turn(e: WheelEvent): void {
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    const rows = e.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? e.deltaY / this.of.row() : e.deltaY / 3;
    // A notch of a wheel is at least one row, a trackpad is as fine as it likes.
    const notch = Math.abs(e.deltaY) >= 100 || e.deltaMode !== WheelEvent.DOM_DELTA_PIXEL;
    this.to(notch ? Math.round(this.#goal) + Math.sign(rows) * Math.max(1, Math.round(Math.abs(rows))) : this.#goal + rows, notch ? SENT : TURNED);
    clearTimeout(this.#wheel);
    this.#wheel = window.setTimeout(() => this.to(Math.round(this.#goal)), 110);
  }

  #grab(down: PointerEvent): void {
    if (down.button) return;
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    const from = this.at;
    const row = this.of.row();
    let trail = [{ y: down.clientY, t: down.timeStamp }];
    let far = 0;
    const off = new AbortController();
    const { signal } = off;
    this.host.setPointerCapture(down.pointerId);
    this.host.addEventListener("pointermove", (e) => {
      far = Math.max(far, Math.abs(e.clientY - down.clientY));
      if (far < CLICK) return;
      trail = [...trail.filter((p) => e.timeStamp - p.t < 90), { y: e.clientY, t: e.timeStamp }];
      const at = from - (e.clientY - down.clientY) / row;
      const held = this.#held(at);
      // Past an end it gives a little.
      this.at = this.#goal = held + (at - held) * 0.3;
      this.of.moved(this.at);
    }, { signal });
    const up = (e: PointerEvent) => {
      off.abort();
      if (far < CLICK) {
        this.to(Math.round(this.at));
        if (e.type === "pointerup") this.of.clicked(e.clientY);
        return;
      }
      const [first] = trail;
      const took = e.timeStamp - first.t;
      const speed = took > 0 ? (first.y - e.clientY) / row / took : 0;
      this.to(Math.round(this.at + speed * THROWN), Math.abs(speed) > 0.002 ? THROWN / 2 : SENT);
    };
    this.host.addEventListener("pointerup", up, { signal });
    this.host.addEventListener("pointercancel", up, { signal });
  }
}
