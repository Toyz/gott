import { LoomElement, app, component, css, mount, prop, reactive, styles, watch } from "@toyz/loom";
import { LoomRouter, route } from "@toyz/loom/router";
import { Finds, type Found, type Server, type Volume, type Word, answers, inAnyGame, plain, wordsWith } from "../solver";
import { NEWEST, VOLUMES, atlasOf, called, cross, crossed, loadGames, without } from "../state";
import { flood } from "../tokens";
import { facts, floors, statue, when } from "./effects";
import "./field";
import { ANY, ANY_GAME } from "./header";
import { type GottReel, type Line, type Rows, lines } from "./reel";
import { base, board, kindOf, links, to } from "./shared";

const look = css`
  /* First what is looked for, then where it is; over each list what narrows it. */
  main { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 3fr); column-gap: calc(var(--gap) + var(--tick)); margin-top: 1.5rem; }
  .pick, .answer { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
  .pick > *, .answer > * { flex: none; }
  .pick > gott-reel, .answer > gott-reel { flex: 1; min-height: 0; --row: clamp(2.1rem, 4.6vh, 2.7rem); margin-top: 0.6rem; }
  .kinds { display: grid; gap: 0.15rem; margin-top: 0.9rem; font-size: 0.95rem; }
  .kinds div { display: flex; flex-wrap: wrap; gap: 0.1rem 0.95rem; }
  .kinds button { opacity: 0.68; border-bottom: 2px solid transparent; }
  .kinds button:hover { opacity: 1; }
  .kinds button[aria-pressed="true"] { opacity: 1; border-color: currentColor; }
  .kinds button:focus-visible { opacity: 1; border-bottom-style: dotted; border-color: currentColor; }

  .lead { font-size: 1.3rem; line-height: 2.8rem; }
  .enter { margin: 0.1rem 0 0.9rem; font-size: var(--word); line-height: 1.25; white-space: nowrap; }
  .enter span { position: relative; }
  .enter span::before {
    content: ""; position: absolute; right: 100%; top: 50%; width: var(--tick); height: 2px; margin: -1px 0.5vw 0 0; background: currentColor;
  }
  .others { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 0 1.5rem; margin-top: 1.3rem; }
  .step { display: flex; align-items: center; justify-content: space-between; height: 2.8rem; box-shadow: 0 1px; }
  .step span { font-size: 1.1rem; }
  .step button { font-size: 1.6rem; line-height: 1; width: 1.4rem; text-align: center; }
  .step button:first-child { text-align: left; }
  .step button:last-child { text-align: right; }
  .step button[aria-disabled="true"] { opacity: 0.3; cursor: default; }
  .step button:focus-visible { outline: 2px dotted; }
  .sets { display: flex; flex-wrap: wrap; align-items: center; gap: 0 1.4rem; grid-column: 2 / 4; }
  .pools { flex: 1; min-height: 0; margin-top: 0.8rem; --row: clamp(2.1rem, 4.6vh, 2.7rem); }
  .pick > .nothing, .answer > .nothing { align-self: start; margin-top: 0.6rem; }
  @media (max-width: 52rem) {
    main { display: block; margin-top: 0.8rem; }
    .pick > gott-reel { flex: none; height: 12rem; --row: 2.2rem; }
    .pick > .nothing { min-height: 12.6rem; padding-top: 0.6rem; }
    .answer { margin-top: 1.4rem; }
    .answer > gott-reel { flex: none; height: 22rem; --row: 2.4rem; }
    .lead { font-size: 1.1rem; line-height: 1.4; }
    .enter { display: block; margin-top: 0.4rem; padding-left: 1.4rem; font-size: 1.9rem; line-height: 1.3; }
    .enter span { display: block; }
    .enter span::before { width: 0.9rem; margin-right: 0.5rem; }
    .limits { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .limits gott-field { grid-column: 1 / -1; }
    .step span { font-size: 0.95rem; }
    .sets { grid-column: 1 / -1; padding: 0.7rem 0; }
    .pools gott-reel { height: 24rem; }
  }
`;

/** How the kinds of the first two groups of items end: the weapons, called by who has them, and the armour. */
const GROUPS = [["Blade", "Blademaster", "Axe", "Arm", "Wavemaster"], ["armour"]];

const FLOORS = 5;
const FOES = 99;
const NONE = new Finds([[], [], []], new Float64Array());
/** More than anybody turns through. */
const MOST = 100_000;

/** How often a statue has it: "1 in 5", or in a hundred where the other two items can be it as well. */
function odds(chance: number): string {
  const fifths = Math.round(chance * 5);
  if (Math.abs(chance * 5 - fifths) > 1e-9) return `${Math.round(100 * chance)} in 100`;
  return fifths === 5 ? "always" : `${fifths} in 5`;
}

const group = (f: Found) => `${odds(f.chance)}, ${floors(f.floors)}, foes up to ${f.foeLevel}`;
const same = (a: Found, b: Found | null) => a.server === b?.server && a.words.join() === b.words.join();

/** The addresses that can give an item. */
@route("/find")
@component("gott-find")
@styles(base, links, board, look)
export class GottFind extends LoomElement {
  @prop({ query: "v", sync: true }) accessor v = ANY_GAME;
  @prop({ query: "s", sync: true }) accessor s = "";
  @prop({ query: "i", sync: { history: "push" } }) accessor i = "";
  @prop({ query: "floors", sync: true }) accessor floors = FLOORS;
  @prop({ query: "foes", sync: { debounce: 200 } }) accessor foes = FOES;
  /** The game that is chosen; for any the last, which has all that the others have. */
  @reactive accessor volume: Volume | null = null;
  #games: Volume[] = [];
  /** Whether the keywords are out to be crossed out. */
  @reactive accessor crossing = false;
  /** What is typed to find a keyword, and to find an item. */
  @reactive accessor typed = "";
  @reactive accessor sought = "";
  /** The one kind of item that is listed; empty for all. */
  @reactive accessor kind = "";
  @reactive accessor found: Finds = NONE;
  /** The area that is told in full. */
  @reactive accessor told: Found | null = null;
  #all: Finds = NONE;
  /** The rows of the list: an area by its place, and less than 0 for a line that says what the next ones share. */
  #rows: number[] = [];
  /** Another with every search, for the list to begin at its top. */
  #search = 0;

  @mount
  begin() {
    void this.load();
    return crossed.subscribe(() => this.search());
  }

  @watch("v")
  async load() {
    this.#games = await loadGames();
    this.volume = this.#games[this.game] ?? this.#games.at(-1)!;
    this.search();
  }

  /** The place of the game that is chosen among the four; -1 for any. */
  get game(): number {
    return VOLUMES.findIndex((v) => v.id === this.v);
  }

  /** Whose keywords are crossed out: a game's, or those of any. */
  get whose(): string {
    return this.game < 0 ? ANY_GAME : this.v;
  }

  @watch("s")
  @watch("i")
  @watch("floors")
  @watch("foes")
  search() {
    const volume = this.volume;
    if (!volume) return;
    const { game } = this;
    const query = {
      servers: this.servers(volume),
      items: new Set([Number(this.i)]),
      without: without(volume, this.whose),
      maxFloors: Number(this.floors),
      maxFoeLevel: Number(this.foes),
    };
    if (!this.i || !query.servers.length) this.#all = NONE;
    else if (game < 0) this.#all = inAnyGame(this.#games.map(atlasOf), query);
    else this.#all = atlasOf(volume).find({ ...query, game });
    this.narrow();
  }

  /** Those of the areas found that have what is typed in their keywords, all of it. */
  @watch("typed")
  narrow() {
    const volume = this.volume;
    if (!volume) return;
    // An address has nine words in it at most.
    const parts = plain(this.typed).split(" ").filter(Boolean).slice(0, 9);
    const having = parts.map((part) => new Set(volume.tables.words.filter((w) => answers(w.text, part) >= 0).map((w) => w.id)));
    const found = this.#all.having(having);
    this.#rows = [];
    for (let n = 0; n < Math.min(found.length, MOST); n++) {
      if (!n || found.kind(n) !== found.kind(n - 1)) this.#rows.push(-1 - n);
      this.#rows.push(n);
    }
    this.#search++;
    // With none left by what is typed the last one stays.
    const [best] = [found, this.#all].filter((f) => f.length);
    this.told = best?.at(0) ?? null;
    this.found = found;
  }

  /** The server asked for, or `ANY`. */
  asked(volume: Volume): number {
    return volume.tables.servers.find((s) => this.s !== "" && s.id === Number(this.s))?.id ?? ANY;
  }

  /** The servers to look on: the one asked for, or all that have the item. */
  servers(volume: Volume): number[] {
    const asked = this.asked(volume);
    return asked === ANY ? this.having(volume).map((s) => s.id) : [asked];
  }

  having(volume: Volume): Server[] {
    return volume.tables.servers.filter((s) => this.lists(volume, s.id).length);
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
      text: [items[code].name, kindOf(items[code])],
    }));
  }

  /** Of those the ones of the kind, with all that is typed in the name or the kind. */
  listed(volume: Volume): Line[] {
    const sought = plain(this.sought);
    const parts = sought.split(" ").filter(Boolean);
    const listed = this.given(volume).filter(
      ({ id, text }) =>
        (!this.kind || volume.tables.items[id].kind === this.kind) && parts.every((part) => answers(text.join(" "), part) >= 0),
    );
    if (!sought) return listed;
    // A name that begins with it goes before one that has it somewhere, and that before a kind.
    const rank = ({ text }: Line) => (answers(text[0], sought) + 4) % 4;
    return listed.sort((a, b) => rank(a) - rank(b));
  }

  /** Lists fewer items, or more again. What was open goes on being so if it is still one of them. */
  sift(volume: Volume, sought: string, kind: string) {
    this.sought = sought;
    this.kind = kind;
    const listed = this.listed(volume);
    if (listed.length && (sought || kind) && !listed.some((l) => l.lit)) this.i = String(listed[0].id);
  }

  areas(volume: Volume): Rows {
    const asked = this.asked(volume);
    return {
      length: this.#rows.length,
      line: (i) => {
        const n = this.#rows[i];
        if (n < 0) {
          const f = this.found.at(-1 - n);
          const { name, symbol } = volume.tables.servers.find((s) => s.id === f.server)!;
          const where = [...(this.game < 0 ? [VOLUMES[f.game].name] : []), ...(asked === ANY ? [`${symbol} ${name}`] : [])];
          return { id: -1, head: true, text: [[...where, group(f)].join(", ")] };
        }
        const { words } = this.found.at(n);
        const lit = same(this.found.at(n), this.told);
        // The first of a group stands after its headline, and says all of it.
        const before = this.#rows[i - 1] < 0 || lit ? null : this.found.at(n - 1).words;
        const again = !before || words[0] !== before[0] ? 0 : words[1] !== before[1] ? 1 : 2;
        return { id: n, lit, same: again, text: words.map((id) => volume.words.get(id)!.text) };
      },
    };
  }

  update() {
    const volume = this.volume;
    if (!volume) return;
    const { tables } = volume;
    const given = this.given(volume);
    const listed = this.listed(volume);
    const item = tables.items[Number(this.i)];
    const v = this.game < 0 || this.v === NEWEST ? "" : this.v;
    const { told } = this;
    if (told) flood(this.#games[told.game].area(told.server, told.words)!.element);
    return (
      <>
        <gott-header
          asks={item ? `Where is ${item.name}?` : "Where is it?"}
          volume={this.whose}
          any={true}
          server={this.asked(volume)}
          servers={tables.servers}
          other={to("/", { v, s: this.s })}
          called="Start from the keywords"
          pickVolume={(id: string) => (this.v = id)}
          pickServer={(id: number) => (this.s = id === ANY ? "" : String(id))}
        ></gott-header>
        <main>
          <section class="pick" aria-label="Item">
            <gott-field
              class="items"
              label="Find an item"
              text={this.sought}
              typed={(text: string) => this.sift(volume, text, this.kind)}
              down={() => this.shadowRoot!.querySelector<GottReel>(".pick gott-reel")?.focus()}
            ></gott-field>
            {this.kinds(volume, given)}
            {listed.length ? (
              <gott-reel
                loom-key={`items${tables.volume}`}
                look="item"
                label="Item"
                rows={lines(listed)}
                high={Boolean(this.sought || this.kind)}
                index={Math.max(listed.findIndex((l) => l.lit), 0)}
                rest={(code: number) => (this.i || code !== given[0].id ? (this.i = String(code)) : null)}
                choose={(code: number) => (this.i = String(code))}
              ></gott-reel>
            ) : (
              <p class="nothing">{this.game < 0 ? "No statue of the four games has such an item." : `${called(this.v)} has no such item in its statues.`}</p>
            )}
          </section>
          <section class="answer" aria-label="Keywords">
            {this.crossing ? this.pools(volume) : told ? this.answer(told) : <p class="nothing">{this.nothing(volume)}</p>}
          </section>
        </main>
      </>
    );
  }

  /** All, the weapons, the armour, and what is left. */
  kinds(volume: Volume, given: Line[]) {
    const all = [...new Set(given.map((l) => volume.tables.items[l.id].kind))];
    const group = (kind: string) => {
      const at = GROUPS.findIndex((ends) => ends.some((end) => kind.endsWith(end)));
      return at < 0 ? GROUPS.length : at;
    };
    const button = (kind: string, says: string) => (
      <button loom-key={says} aria-label={kind || says} aria-pressed={String(kind === this.kind)} onClick={() => this.sift(volume, this.sought, kind)}>
        {says}
      </button>
    );
    return (
      <div class="kinds" role="group" aria-label="Kind of item">
        {[0, 1, 2].map((n) => (
          <div>
            {n ? null : button("", "All")}
            {all
              .filter((kind) => group(kind) === n)
              // Read on: "Head, Body, Hand, Leg armour".
              .map((kind, i, { length }) => button(kind, n === 1 && i < length - 1 ? kind.replace(" armour", "") : kind))}
          </div>
        ))}
      </div>
    );
  }

  /** The line to find a keyword on, among the areas or among those to cross out. */
  line(label: string) {
    return (
      <gott-field
        loom-key="line"
        label={label}
        text={this.typed}
        typed={(text: string) => (this.typed = text)}
        down={() => this.shadowRoot!.querySelector<GottReel>(".answer gott-reel")?.focus()}
      ></gott-field>
    );
  }

  /** The three keywords to enter, what is there, and the other areas that would do. */
  answer(told: Found) {
    const volume = this.#games[told.game];
    const { tables } = volume;
    const { server } = told;
    const area = volume.area(server, told.words)!;
    const about = facts(volume, area);
    const { name, symbol } = tables.servers.find((s) => s.id === server)!;
    const more = this.found.length - 1;
    const others =
      more > 0 ? `Or one of ${more.toLocaleString("en")} more` : more < 0 ? "None of the others has that keyword" : "No other area";
    const out = crossed.value[this.whose]?.length ?? 0;
    const chance = odds(told.chance);
    // A few names were put right from one game to the next.
    const [theirs, ours] = [tables, this.volume!.tables].map((t) => t.items[Number(this.i)]?.name);
    const open = () =>
      void app.get(LoomRouter).go(to("/", { v: tables.volume === NEWEST ? "" : tables.volume, s: server, w: told.words.join(".") }));
    return (
      <>
        <p class="lead">
          In {called(tables.volume)}, enter these three keywords at the Chaos Gate of {symbol} {name}
        </p>
        <div class="three enter">
          {told.words.map((id) => (
            <span>{volume.words.get(id)!.text}</span>
          ))}
        </div>
        <dl class="facts">
          <dt>Games</dt>
          <dd>{when(this.#games, server, told.words)}</dd>
          <dt>Area</dt>
          <dd>{about.gate}</dd>
          {about.locks ? [<dt>Gate</dt>, <dd>{about.locks}</dd>] : null}
          <dt>Field</dt>
          <dd>{about.field}</dd>
          <dt>Dungeon</dt>
          <dd>{about.dungeon}</dd>
          <dt>Statue</dt>
          <dd>
            {statue(area)}
            {theirs === ours ? "" : `, where it is called ${theirs}`}, {chance === "always" ? "which always has it" : `${chance} to have it`}.{" "}
            <button class="link" onClick={open}>
              See the sum, and what else it can have
            </button>
          </dd>
        </dl>
        <div class="others">
          <p class="lead">{others}</p>
          <p>
            {out ? `${out} left out. ` : ""}
            <button class="link" onClick={() => this.cross(true)}>
              Leave out keywords you lack
            </button>
          </p>
        </div>
        <div class="three limits">
          {this.line("With the keyword")}
          {this.step(Number(this.floors), FLOORS, 1, 1, (n) => (n ? `up to ${floors(n)}` : "any floors"), (n) => (this.floors = n))}
          {this.step(Number(this.foes), FOES, 10, 10, (n) => (n ? `foes up to ${n}` : "foes of any level"), (n) => (this.foes = n))}
        </div>
        {this.found.length ? (
          <gott-reel
            loom-key={`areas${this.#search}`}
            look="area"
            label="The areas that can have it"
            rows={this.areas(volume)}
            choose={(n: number) => (this.told = this.found.at(n))}
          ></gott-reel>
        ) : null}
      </>
    );
  }

  /** A limit that goes up and down, and is none at its top. */
  step(now: number, top: number, by: number, least: number, says: (n: number | null) => string, set: (n: number) => void) {
    const less = now >= top ? Math.floor((top - 1) / by) * by : now - by;
    const more = now + by >= top ? top : now + by;
    const end = (dead: boolean, says: string, sign: string, n: number) => (
      <button aria-label={says} aria-disabled={String(dead)} onClick={() => (dead ? null : set(n))}>
        {sign}
      </button>
    );
    return (
      <div class="step">
        {end(now <= least, "Fewer", "−", less)}
        <span>{says(now >= top ? null : now)}</span>
        {end(now >= top, "More", "+", more)}
      </div>
    );
  }

  cross(on: boolean) {
    this.typed = "";
    this.crossing = on;
  }

  nothing(volume: Volume) {
    if (!this.i) return "Choose an item to see which keywords lead to it.";
    const having = this.having(volume);
    if (!having.length) {
      return (
        <>
          {called(volume.tables.volume)} does not have it.{" "}
          <button class="link" onClick={() => (this.v = ANY_GAME)}>
            Look in any game
          </button>
        </>
      );
    }
    const asked = this.asked(volume);
    if (asked === ANY || having.some((s) => s.id === asked)) return this.loosen();
    return (
      <>
        {volume.tables.servers.find((s) => s.id === asked)!.name} does not have it, but{" "}
        {having.map((s) => s.name).join(" and ")} {having.length > 1 ? "do" : "does"}.{" "}
        <button class="link" onClick={() => (this.s = "")}>
          Look on any server
        </button>
      </>
    );
  }

  /** The keywords the volume gives, a list for each place in an address, to be crossed out and brought back. */
  pools(volume: Volume) {
    const out = without(volume, this.whose);
    const typed = plain(this.typed);
    const given = (slot: string) =>
      wordsWith(volume.tables.words.filter((w) => w.slot === slot && w.held !== null), typed);
    return (
      <>
        <p class="lead">Click the keywords you do not have. No area that needs one will be shown.</p>
        <div class="three">
          {this.line("Find a keyword")}
          <div class="sets">{this.sets(volume)}</div>
        </div>
        <div class="three pools">
          {["A", "B", "C"].map((slot, i) => (
            <gott-reel
              loom-key={`pool${slot}`}
              look="pool"
              label={["First keywords", "Second keywords", "Third keywords"][i]}
              rows={lines(given(slot).map((w) => ({ id: w.id, text: [w.text], out: out.has(w.id) })))}
              choose={(id: number) => cross(this.whose, [volume.words.get(id)!], !out.has(id))}
            ></gott-reel>
          ))}
        </div>
      </>
    );
  }

  /** Nothing is left within the limits: the way back. */
  loosen() {
    const free = () => {
      this.floors = FLOORS;
      this.foes = FOES;
    };
    const out = crossed.value[this.whose]?.length ?? 0;
    const limited = Number(this.floors) < FLOORS || Number(this.foes) < FOES;
    return (
      <>
        No area is left.{" "}
        {limited ? (
          <button class="link" onClick={free}>
            Any floors and foes
          </button>
        ) : null}
        {limited && out ? ", or " : ""}
        {out ? (
          <button class="link" onClick={() => this.cross(true)}>
            bring back some of the {out} keywords you left out
          </button>
        ) : null}
      </>
    );
  }

  sets(volume: Volume) {
    const given = volume.tables.words.filter((w) => w.held !== null);
    const only = (keep: (w: Word) => boolean) => {
      cross(this.whose, given, false);
      cross(this.whose, given.filter((w) => !keep(w)), true);
    };
    const link = (says: string, does: () => void) => (
      <button class="link" onClick={does}>
        {says}
      </button>
    );
    return (
      <>
        {link("Done", () => this.cross(false))}
        {this.game < 0 ? null : link("Keep only this game's", () => only((w) => w.held !== "carried"))}
        {this.game < 0 ? null : link("Keep only those of its start", () => only((w) => w.held === "start"))}
        {link("Keep all", () => only(() => true))}
      </>
    );
  }
}
