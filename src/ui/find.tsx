import { LoomElement, app, component, css, mount, prop, reactive, styles, watch } from "@toyz/loom";
import { LoomRouter, route } from "@toyz/loom/router";
import type { Address, Found, Volume, Word } from "../solver";
import { NEWEST, atlasOf, cross, crossed, loadVolume, without } from "../state";
import { flood } from "../tokens";
import { floors } from "./effects";
import "./header";
import { type Line, type Rows, lines } from "./reel";
import { base, board, kindOf, links, to } from "./shared";

const look = css`
  .step { display: flex; align-items: baseline; gap: 0.9rem; }
  .step button { font-size: 1.6rem; line-height: 1; width: 1.1rem; text-align: center; }
  .step button[aria-disabled="true"] { opacity: 0.3; cursor: default; }
  .step button:focus-visible { text-decoration: underline; }
  .kinds { display: flex; flex-wrap: wrap; gap: 0.1rem 1.1rem; }
  .nothing { grid-column: 1 / 4; grid-row: 1; align-self: center; font-size: 1.3rem; max-width: 34ch; }
  @media (max-width: 52rem) {
    .board { grid-template-rows: 15.5rem auto 24rem auto; }
    .board > gott-reel[look="treasure"] { grid-row: 1; }
    .foot.last { grid-row: 2; }
    .board > gott-reel[look="area"], .board > gott-reel[look="pool"], .nothing { grid-row: 3; }
    .board > gott-reel[look="area"] { --row: 3.4rem; }
    .foot { grid-row: 4; }
    .step { flex-wrap: wrap; gap: 0 0.6rem; }
  }
`;

const FLOORS = 5;
const FOES = 99;
/** More than anybody turns through. */
const MOST = 100_000;

/** The addresses that can give an item. */
@route("/find")
@component("gott-find")
@styles(base, links, board, look)
export class GottFind extends LoomElement {
  @prop({ query: "v", sync: true }) accessor v = NEWEST;
  @prop({ query: "s", sync: true }) accessor s = "";
  @prop({ query: "i", sync: { history: "push" } }) accessor i = "";
  @prop({ query: "floors", sync: true }) accessor floors = FLOORS;
  @prop({ query: "foes", sync: { debounce: 200 } }) accessor foes = FOES;
  @reactive accessor volume: Volume | null = null;
  /** Whether the words are out to be crossed out. */
  @reactive accessor words = false;
  @reactive accessor found: Found[] = [];

  @mount
  begin() {
    void this.load();
    return crossed.subscribe(() => this.search());
  }

  @watch("v")
  async load() {
    this.volume = await loadVolume(this.v);
    this.search();
  }

  @watch("s")
  @watch("i")
  @watch("floors")
  @watch("foes")
  search() {
    const volume = this.volume;
    const item = Number(this.i);
    if (!volume || !this.i) return void (this.found = []);
    this.found = atlasOf(volume).find({
      server: this.server(volume),
      items: new Set([item]),
      without: without(volume),
      maxFloors: Number(this.floors),
      maxFoeLevel: Number(this.foes),
    });
  }

  /** The server asked for; else the first that has the item; else the volume's last. */
  server(volume: Volume): number {
    const { servers } = volume.tables;
    const asked = servers.find((s) => this.s !== "" && s.id === Number(this.s));
    return (asked ?? servers.find((s) => this.lists(volume, s.id).length) ?? servers[servers.length - 1]).id;
  }

  /** The lists of a server that have the item: elements, and -1 for the extras. */
  lists(volume: Volume, server: number): number[] {
    const { first, extras } = volume.tables.statue;
    const item = Number(this.i);
    const lists = first[server].flatMap((list, element) => (list.includes(item) ? [element] : []));
    return extras[server].includes(item) ? [...lists, -1] : lists;
  }

  /** What the volume's servers give, by kind, the strongest last. */
  given(volume: Volume): Line[] {
    const { statue, servers, items } = volume.tables;
    const codes = [...new Set(servers.flatMap(({ id }) => [...statue.first[id].flat(), ...statue.extras[id]]))].filter((c) => items[c]);
    // The upper half of a code is the kind.
    const order = (a: number, b: number) => (a >> 16) - (b >> 16) || a - b;
    return codes.sort(order).map((code) => ({
      id: code,
      lit: String(code) === this.i,
      text: ["", items[code].name, kindOf(items[code])],
    }));
  }

  areas(volume: Volume): Rows {
    const text = (id: number) => volume.words.get(id)!.text;
    return {
      length: Math.min(this.found.length, MOST),
      line: (i) => {
        const { words, first, chance, floors: n, foeLevel } = this.found[i];
        const odds = first ? `${first} in 5` : `${Math.round(100 * chance)} in 100`;
        return { id: i, text: [...words.map(text), `${odds}, ${floors(n)}, foes ${foeLevel}`] };
      },
    };
  }

  update() {
    const volume = this.volume;
    if (!volume) return;
    const { tables } = volume;
    const server = this.server(volume);
    const given = this.given(volume);
    const item = tables.items[Number(this.i)];
    const name = tables.servers.find((s) => s.id === server)!.name;
    const v = this.v === NEWEST ? "" : this.v;
    const [best] = this.found;
    if (best) flood(volume.area(server, best.words)!.element);
    const open = (words: Address) => void app.get(LoomRouter).go(to("/", { v, s: server, w: words.join(".") }));
    return (
      <>
        <gott-header
          title={item ? `Where is ${item.name}?` : "Where is it?"}
          volume={tables.volume}
          server={server}
          servers={tables.servers}
          other={to("/", { v, s: this.s })}
          called="Start from the words"
          pickVolume={(id: string) => (this.v = id)}
          pickServer={(id: number) => (this.s = String(id))}
        ></gott-header>
        <main class="board">
          {this.words ? (
            this.pool(volume)
          ) : this.found.length ? (
            <gott-reel
              loom-key={`areas${this.i}/${server}/${tables.volume}`}
              look="area"
              label="The areas that can have it"
              rows={this.areas(volume)}
              choose={(i: number) => open(this.found[i].words)}
            ></gott-reel>
          ) : (
            <p class="nothing">{item ? this.nothing(volume, server, name) : "Turn to an item, or click the list and type its name."}</p>
          )}
          <gott-reel
            loom-key={`items${tables.volume}`}
            look="treasure"
            label="Item"
            rows={lines(given)}
            index={Math.max(given.findIndex((l) => l.lit), 0)}
            rest={(code: number) => this.i || code !== given[0].id ? (this.i = String(code)) : null}
            choose={(code: number) => (this.i = String(code))}
          ></gott-reel>
          <div class="foot">
            <p>Floors</p>
            {this.step(Number(this.floors), FLOORS, 1, 1, (n) => (this.floors = n))}
          </div>
          <div class="foot">
            <p>Level of the foes</p>
            {this.step(Number(this.foes), FOES, 10, 10, (n) => (this.foes = n))}
          </div>
          <div class="foot">
            <p>Words</p>
            {this.words ? this.sets(volume) : (
              <p>
                <button class="link" onClick={() => (this.words = true)}>Cross out those you lack</button>
              </p>
            )}
          </div>
          <div class="foot last">
            {item ? (
              <p>
                {this.found.length.toLocaleString("en")} {this.found.length === 1 ? "area" : "areas"} on {name} can have it, the
                likeliest first, then the shortest and the safest.
              </p>
            ) : null}
            <section class="kinds">
              {given.filter((l, i) => tables.items[l.id].kind !== tables.items[given[i - 1]?.id]?.kind).map(({ id }) => (
                <button class="link" onClick={() => (this.i = String(id))}>
                  {tables.items[id].kind}
                </button>
              ))}
            </section>
          </div>
        </main>
      </>
    );
  }

  /** A limit that goes up and down, and is none at its top. */
  step(now: number, top: number, by: number, least: number, set: (n: number) => void) {
    const less = now >= top ? Math.floor((top - 1) / by) * by : now - by;
    const more = now + by >= top ? top : now + by;
    const end = (dead: boolean, says: string, sign: string, n: number) => (
      <button aria-label={says} aria-disabled={String(dead)} onClick={() => (dead ? null : set(n))}>
        {sign}
      </button>
    );
    return (
      <p class="step">
        {end(now <= least, "Fewer", "−", less)}
        <span>{now >= top ? "any" : `up to ${now}`}</span>
        {end(now >= top, "More", "+", more)}
      </p>
    );
  }

  nothing(volume: Volume, server: number, name: string) {
    if (this.lists(volume, server).length) return "No area is left. Allow more floors or stronger foes, or bring back some words.";
    const elsewhere = volume.tables.servers.filter((s) => this.lists(volume, s.id).length);
    if (!elsewhere.length) return "No server of this volume has it.";
    return (
      <>
        {name} does not have it. Look on{" "}
        {elsewhere.map((s, i) => (
          <>
            {i ? ", " : ""}
            <button class="link" onClick={() => (this.s = String(s.id))}>
              {s.name}
            </button>
          </>
        ))}
        .
      </>
    );
  }

  /** The words the volume gives, a reel for each slot, to be crossed out and brought back. */
  pool(volume: Volume) {
    const out = without(volume);
    const given = (slot: string) =>
      volume.tables.words.filter((w) => w.slot === slot && w.held !== null).sort((a, b) => a.text.localeCompare(b.text));
    return ["A", "B", "C"].map((slot, i) => (
      <gott-reel
        loom-key={`pool${slot}`}
        look="pool"
        label={["First words", "Second words", "Third words"][i]}
        rows={lines(given(slot).map((w) => ({ id: w.id, text: [w.text], out: out.has(w.id) })))}
        choose={(id: number) => cross(volume, [volume.words.get(id)!], !out.has(id))}
      ></gott-reel>
    ));
  }

  sets(volume: Volume) {
    const given = volume.tables.words.filter((w) => w.held !== null);
    const only = (keep: (w: Word) => boolean) => {
      cross(volume, given, false);
      cross(volume, given.filter((w) => !keep(w)), true);
    };
    const link = (says: string, does: () => void) => (
      <p>
        <button class="link" onClick={does}>
          {says}
        </button>
      </p>
    );
    return (
      <>
        {link("Done", () => (this.words = false))}
        {link("Only this volume's", () => only((w) => w.held !== "carried"))}
        {link("Only a new game's", () => only((w) => w.held === "start"))}
        {link("All of them", () => only(() => true))}
      </>
    );
  }
}
