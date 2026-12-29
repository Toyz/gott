import { LoomElement, component, css, event, prop, styles } from "@toyz/loom";
import type { Server } from "../solver";
import { VOLUMES } from "../state";
import { base, links } from "./shared";

const look = css`
  :host { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.6rem 3rem; align-items: baseline; }
  h1 { font-size: clamp(1.3rem, 2vw, 1.75rem); line-height: 1.2; }
  .ways { margin-top: 0.35rem; }
  .ways > * + * { margin-left: 1.4rem; }
  .choices { display: grid; gap: 0.35rem; justify-items: end; }
  .choices div { display: flex; flex-wrap: wrap; gap: 0.2rem 1.4rem; }
  .choices button { opacity: 0.68; border-bottom: 2px solid transparent; }
  .choices button:hover { opacity: 1; }
  .choices button[aria-pressed="true"] { opacity: 1; border-color: currentColor; }
  .choices button:focus-visible { opacity: 1; border-bottom-style: dotted; border-color: currentColor; }
  @media (max-width: 52rem) {
    .choices { justify-items: start; }
    .choices div { gap: 0.2rem 1.05rem; }
  }
`;

/** What is asked, the other way to ask it, the volume and the server. */
@component("gott-header")
@styles(base, links, look)
export class GottHeader extends LoomElement {
  @prop accessor title = "";
  @prop accessor volume = "";
  @prop accessor server = 0;
  @prop accessor servers: Server[] = [];
  /** The other page: where it is with what it should open on, and what it is called here. */
  @prop accessor other = "/";
  @prop accessor called = "";
  @event<(id: string) => void>() accessor pickVolume: ((id: string) => void) | null = null;
  @event<(id: number) => void>() accessor pickServer: ((id: number) => void) | null = null;
  @event<() => void>() accessor spin: (() => void) | null = null;

  update() {
    return (
      <>
        <div>
          <h1>{this.title}</h1>
          <p class="ways">
            {this.spin ? (
              <button class="link" onClick={() => this.spin?.()}>
                Spin all three
              </button>
            ) : null}
            <a class="link" href={`#${this.other}`}>
              {this.called}
            </a>
          </p>
        </div>
        <div class="choices">
          <div role="group" aria-label="Volume">
            {VOLUMES.map((v) => (
              <button aria-pressed={String(v.id === this.volume)} onClick={() => this.pickVolume?.(v.id)}>
                {v.name}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Server">
            {this.servers.map((s) => (
              <button loom-key={s.id} aria-pressed={String(s.id === this.server)} onClick={() => this.pickServer?.(s.id)}>
                {s.name}
              </button>
            ))}
          </div>
        </div>
      </>
    );
  }
}
