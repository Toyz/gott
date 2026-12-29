import { LoomElement, component, css, event, prop, query, styles } from "@toyz/loom";
import { base, links } from "./shared";

const look = css`
  :host { display: flex; align-items: baseline; gap: 1rem; min-width: 0; height: 2.8rem; box-sizing: border-box; box-shadow: 0 1px; transition: box-shadow 160ms; }
  :host(:focus-within) { box-shadow: 0 3px; }
  input { all: unset; flex: 1; min-width: 0; font-size: 1.3rem; line-height: 2.7rem; cursor: text; }
  input::placeholder { color: inherit; opacity: 0.7; }
  ::selection { background: var(--ink); color: var(--ground); }
`;

/** Not the browser's red line under the game's words; left out, it would be on. */
const PLAIN = { spellcheck: "false", autocapitalize: "off", autocorrect: "off", enterkeyhint: "go" } as object;

/** A line to type on. What is found shows where it is on the page. */
@component("gott-field")
@styles(base, links, look)
export class GottField extends LoomElement {
  @prop accessor label = "";
  @prop accessor text = "";
  @event<(text: string) => void>() accessor typed: ((text: string) => void) | null = null;
  /** The best of what was found is taken. */
  @event<() => void>() accessor enter: (() => void) | null = null;
  /** Down, into what was found. */
  @event<() => void>() accessor down: (() => void) | null = null;
  @query("input") accessor line!: HTMLInputElement;

  key(e: KeyboardEvent) {
    const does: Record<string, () => void> = {
      Enter: () => this.enter?.(),
      ArrowDown: () => this.down?.(),
      Escape: () => this.typed?.(""),
    };
    if (e.isComposing || !(e.key in does)) return;
    e.preventDefault();
    does[e.key]();
  }

  clear() {
    this.typed?.("");
    this.line.focus();
  }

  update() {
    return (
      <>
        <input
          type="text"
          value={this.text}
          placeholder={this.label}
          aria-label={this.label}
          autocomplete="off"
          {...PLAIN}
          onInput={(e: Event) => this.typed?.((e.target as HTMLInputElement).value)}
          onKeyDown={(e: KeyboardEvent) => this.key(e)}
        />
        {this.text ? (
          <button class="link" onClick={() => this.clear()}>
            Clear
          </button>
        ) : null}
      </>
    );
  }
}
