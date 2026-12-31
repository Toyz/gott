import { LoomElement, component, css, event, mount, prop, query, reactive, styles, watch } from "@toyz/loom";
import { Roll, type Rolled } from "./roll";
import { base } from "./shared";

export interface Line {
  id: number;
  /** The columns, by the reel's look. */
  text: string[];
  /** One of those that count. */
  lit?: boolean;
  /** Struck out. */
  out?: boolean;
  /** So many of its first columns say what the row before it says. */
  same?: number;
  /** It says what the rows after it have in common, and is none to choose. */
  head?: boolean;
}

/** The rows of a reel, made as they come into sight. */
export interface Rows {
  length: number;
  line(index: number): Line;
}

export const lines = (all: Line[]): Rows => ({ length: all.length, line: (i) => all[i] });

const look = css`
  :host { display: block; position: relative; min-width: 0; min-height: 0; }
  .roll { position: absolute; inset: 0; overflow: hidden; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; outline: 0; }
  .roll:active { cursor: grabbing; }
  .rows { position: absolute; inset: 0 0 auto; will-change: transform; }
  .line { position: absolute; left: 0; right: 0; height: var(--row); display: flex; align-items: center; white-space: nowrap; }
  .probe { position: absolute; height: var(--row); visibility: hidden; }

  /* The mark a word is read at. */
  :host([look="word"])::before {
    content: ""; position: absolute; right: 100%; top: 50%; width: var(--tick); height: 2px; margin: -1px 0.5vw 0 0; background: currentColor;
    transition: width 160ms, height 160ms, margin 160ms;
  }
  :host([look="word"]:focus-within)::before { height: 8px; margin-top: -4px; }
  :host([look="word"]) .line { font-size: var(--word); line-height: 1; }
  :host([look="word"]) .roll {
    --near: rgb(0 0 0 / 0.38);
    mask-image: linear-gradient(
      transparent, var(--near) calc(50% - var(--row) / 2), #000 calc(50% - var(--row) / 2),
      #000 calc(50% + var(--row) / 2), var(--near) calc(50% + var(--row) / 2), transparent
    );
  }

  /* The words that were searched for, read from the top. */
  :host([look="match"]) .line { font-size: var(--word); line-height: 1; }
  :host([look="match"]) .lit { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 0.16em; }
  :host([look="match"]) .line:hover { text-decoration: underline; text-underline-offset: 0.16em; }

  :host(:not([look="word"])) .line { cursor: pointer; }
  :host([look="treasure"]) .roll { mask-image: linear-gradient(transparent, #000 18%, #000 82%, transparent); }
  :host([look="treasure"]) .line { gap: 0.9rem; padding-left: 1.1rem; font-size: 1.3rem; opacity: 0.5; transition: opacity 200ms; }
  :host([look="treasure"]) .line:hover { opacity: 0.85; }
  :host([look="treasure"]) .lit { opacity: 1; }
  :host([look="treasure"]) .lit::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 2px; background: currentColor; }
  .line small { font-size: 0.95rem; }
  :host([look="treasure"]) .line > :first-child { flex: none; width: 1.9rem; text-align: right; font-size: 0.9rem; }
  :host([look="treasure"]) .line > :last-child { margin-left: auto; }

  /* What is chosen has the mark the words have, which stands out to the left. */
  :host([look="item"]) .roll, :host([look="area"]) .roll { left: calc(-1 * var(--tick) - 0.5vw); }
  :host([look="item"]) .line, :host([look="area"]) .line { left: calc(var(--tick) + 0.5vw); }
  :host([look="item"]) .lit::before, :host([look="area"]) .lit::before {
    content: ""; position: absolute; right: 100%; top: 50%; width: var(--tick); height: 2px; margin: -1px 0.5vw 0 0; background: currentColor;
  }
  :host([look="item"]) .roll { mask-image: linear-gradient(transparent, #000 18%, #000 82%, transparent); }
  :host([look="item"]) .line { justify-content: space-between; gap: 0.9rem; font-size: 1.3rem; }
  :host([look="item"]) .line:not(.lit) { opacity: 0.6; }
  :host([look="item"]) .line:not(.lit):hover { opacity: 1; }
  :host([look="item"][high]) .roll, :host([look="area"]) .roll, :host([look="pool"]) .roll, :host([look="match"]) .roll { mask-image: linear-gradient(#000 82%, transparent); }
  :host([look="area"]) .line { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); column-gap: var(--gap); font-size: 1.3rem; }
  :host([look="area"]) .line:hover { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 0.22em; }
  .same { opacity: 0.45; }
  .line:hover .same { opacity: 1; }
  :host([look="area"]) .line.head { display: flex; align-items: flex-end; padding-bottom: 0.2rem; font-size: 0.95rem; font-variant-numeric: tabular-nums; opacity: 0.8; cursor: default; text-decoration: none; }

  :host([look="pool"]) .line { font-size: 1.3rem; }
  .out { opacity: 0.55; text-decoration: line-through; text-decoration-thickness: 2px; }
  :host([look="pool"]) .line:hover { text-decoration: line-through; }
  :host([look="pool"]) .out:hover { text-decoration: none; opacity: 0.85; }

  /* Where the keys are. */
  :host(:not([look="word"])) .roll:focus-visible .here { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 0.2em; }

  @media (max-width: 52rem) {
    :host([look="treasure"]) .line { font-size: 1.1rem; gap: 0.6rem; padding-left: 0.7rem; }
    :host([look="item"]) .line { font-size: 1.1rem; }
    :host([look="area"]) .line { font-size: 1.05rem; }
    :host([look="area"]) .line.head { font-size: 0.82rem; }
    :host([look="pool"]) .line { font-size: 1.05rem; }
  }
`;

/** Rows beyond those in sight that are drawn, so that a fast turn shows none missing. */
const SPARE = 6;

/** Rows on a wheel. It turns under a finger, a mouse wheel, the arrows, and letters roll it to a word. */
@component("gott-reel")
@styles(base, look)
export class GottReel extends LoomElement implements Rolled {
  @prop accessor rows: Rows = lines([]);
  @prop accessor look: "word" | "match" | "treasure" | "item" | "area" | "pool" = "word";
  @prop accessor label = "";
  /** The mark is at its top, not in its middle. */
  @prop accessor high = false;
  /** The row it is to stand at. */
  @prop accessor index = 0;
  /** A row has come under the mark. */
  @event<(id: number) => void>() accessor pass: ((id: number) => void) | null = null;
  /** It has come to rest at a row. */
  @event<(id: number) => void>() accessor rest: ((id: number) => void) | null = null;
  /** A row was clicked, or entered. */
  @event<(id: number) => void>() accessor choose: ((id: number) => void) | null = null;
  @reactive accessor from = 0;
  @reactive accessor sight = 0;
  @reactive accessor here = 0;
  @query(".roll") accessor face!: HTMLElement;
  @query(".rows") accessor list!: HTMLElement;
  @query(".probe") accessor probe!: HTMLElement;
  #roll: Roll | null = null;
  #row = 48;
  #high = 0;
  #early = false;
  #typed = "";
  #forget = 0;

  @mount
  begin() {
    this.setAttribute("look", this.look);
    this.raise();
    this.#roll = new Roll(this, this);
    const still = this.#roll.listen();
    const seen = new ResizeObserver(() => this.measure());
    seen.observe(this);
    this.measure();
    // It rolls into place once, a word's reel from a little way off.
    this.#roll.put(this.look === "word" ? this.index + (this.index > 9 ? -9 : 9) : this.index);
    this.#roll.to(this.index, 260);
    return () => {
      still();
      seen.disconnect();
      clearTimeout(this.#forget);
    };
  }

  /** Those that are read from the top stand there, the others in the middle. */
  get #top(): boolean {
    return this.look === "match" || this.look === "area" || this.look === "pool";
  }

  get #mark(): number {
    return this.#top || this.high ? 0 : (this.#high - this.#row) / 2;
  }

  @watch("high")
  raise() {
    this.toggleAttribute("high", this.high);
    if (this.#roll) this.moved(this.#roll.at);
  }

  measure() {
    // Not `offsetHeight`: what it rounds off adds up over a hundred rows.
    this.#row = this.probe?.getBoundingClientRect().height || this.#row;
    this.#high = this.clientHeight;
    this.sight = Math.ceil(this.#high / this.#row) + 2 * SPARE;
    if (this.#roll) this.moved(this.#roll.at);
  }

  @watch("index")
  follow() {
    // The rows it is a place in can come after it, and be more than there were.
    this.#early = this.index > this.count() - 1;
    if (this.#roll && this.#roll.goal !== this.index) this.#roll.to(this.index, 160);
  }

  @watch("rows")
  change() {
    if (!this.#roll) return;
    if (this.#early) this.follow();
    if (this.#roll.at > this.count() - 1) this.#roll.put(this.index);
    else this.moved(this.#roll.at);
  }

  count(): number {
    const fit = this.#top ? Math.floor(this.#high / this.#row) - 2 : 0;
    return Math.max(this.rows.length - Math.max(fit, 0), 1);
  }

  row(): number {
    return this.#row;
  }

  moved(at: number) {
    if (this.list) this.list.style.transform = `translate3d(0, ${Math.round(this.#mark - at * this.#row)}px, 0)`;
    const first = Math.max(0, Math.floor(at - this.#mark / this.#row) - SPARE);
    // Not at every row: the spare ones are there to be used.
    if (Math.abs(first - this.from) > SPARE / 2 || first === 0) this.from = first;
    const here = Math.min(Math.max(Math.round(at), 0), this.rows.length - 1);
    if (this.#top || here === this.here) return;
    this.here = here;
    if (here >= 0) this.pass?.(this.rows.line(here).id);
  }

  rested(index: number) {
    if (index < this.rows.length) this.rest?.(this.rows.line(index).id);
  }

  clicked(y: number) {
    if (!this.#roll) return;
    const row = Math.floor(this.#roll.at + (y - this.getBoundingClientRect().top - this.#mark) / this.#row);
    if (row < 0 || row >= this.rows.length) return;
    if (this.#top) this.here = row;
    if (this.look === "word") this.#roll.to(row, 160);
    this.chosen(row);
  }

  chosen(row: number) {
    const line = row >= 0 && row < this.rows.length ? this.rows.line(row) : null;
    if (line && !line.head) this.choose?.(line.id);
  }

  override focus() {
    this.face.focus();
  }

  /** Brings a row under the mark, or into sight where they are read from the top. */
  go(row: number) {
    let to = Math.min(Math.max(row, 0), this.rows.length - 1);
    if (to < 0) return;
    if (this.rows.line(to).head) to += to < this.here && to > 0 ? -1 : 1;
    if (!this.#top) return this.#roll?.to(to);
    this.here = to;
    const goal = this.#roll?.goal ?? 0;
    const fit = Math.max(Math.floor(this.#high / this.#row) - 3, 1);
    if (to < goal) this.#roll?.to(to);
    else if (to > goal + fit) this.#roll?.to(to - fit);
  }

  key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const at = this.#top ? this.here : (this.#roll?.goal ?? 0);
    const steps: Record<string, number> = {
      ArrowDown: at + 1, ArrowUp: at - 1, PageDown: at + 8, PageUp: at - 8, Home: 0, End: this.rows.length - 1,
    };
    if (e.key in steps) this.go(steps[e.key]);
    else if (e.key === "Enter" || (e.key === " " && !this.#typed)) this.chosen(this.here);
    else if (e.key.length === 1) this.type(e.key.toLowerCase());
    else return;
    e.preventDefault();
  }

  /** Letters roll it to the first row that begins with them, or has them. */
  type(letter: string) {
    clearTimeout(this.#forget);
    this.#forget = window.setTimeout(() => (this.#typed = ""), 900);
    this.#typed += letter;
    const column = this.look === "treasure" ? 1 : 0;
    let has = -1;
    for (let i = 0; i < this.rows.length; i++) {
      const text = this.rows.line(i).text[column].toLowerCase();
      if (text.startsWith(this.#typed)) return this.go(i);
      if (has < 0 && text.includes(this.#typed)) has = i;
    }
    if (has >= 0) this.go(has);
  }

  update() {
    const { rows, from } = this;
    const to = Math.min(from + this.sight, rows.length);
    const seen = Array.from({ length: Math.max(to - from, 0) }, (_, i) => ({ i: from + i, line: rows.line(from + i) }));
    return (
      <div
        class="roll"
        tabIndex={0}
        role="listbox"
        aria-label={this.label}
        aria-activedescendant={`r${this.here}`}
        onKeyDown={(e: KeyboardEvent) => this.key(e)}
      >
        <i class="probe"></i>
        <div class="rows">
          {seen.map(({ i, line }) => (
            <div
              loom-key={i}
              id={`r${i}`}
              role="option"
              aria-selected={String(i === this.here)}
              class={`line${line.head ? " head" : ""}${line.lit ? " lit" : ""}${line.out ? " out" : ""}${i === this.here ? " here" : ""}`}
              style={`top: calc(${i} * var(--row))`}
            >
              {line.text.map((text, n) => ((this.look === "treasure" && n !== 1) || (this.look === "item" && n) ? <small>{text}</small> : <span class={n < (line.same ?? 0) ? "same" : ""}>{text}</span>))}
            </div>
          ))}
        </div>
      </div>
    );
  }
}
