import { LoomElement, app, component, mount, prop, reactive, styles, watch } from "@toyz/loom";
import { LoomRouter, route } from "@toyz/loom/router";
import { type Address, type Area, type Floor, type Heard, LAKE, LAST_PLACE, type Volume, type Word, hear, plain, wordsWith } from "../solver";
import { NEWEST, VOLUMES, called, loadGames, namesOf } from "../state";
import { flood } from "../tokens";
import { SAYS, SHOWN, type Shown, again, against, bare, draws, facts, fieldPortals, listAt, placeOf, statue, sum, told, when } from "./effects";
import "./field";
import "./header";
import "./plan";
import type { Sight } from "./plan";
import { type GottReel, type Rows, lines } from "./reel";
import { base, board, choices, kindOf, links, to } from "./shared";
import { DRAINS, foeLine } from "./sources";

/** What the page opens on: the area the .hack players asked about. */
const WORDS = ["Graceful", "Haunted", "Aqua Field"];

const parse = (text: string): Address | null => {
  const ids = text.split(".").map(Number);
  return ids.length === 3 && ids.every(Number.isInteger) ? (ids as Address) : null;
};

const SLOTS = ["First keyword", "Second keyword", "Third keyword"];

/** Three reels of words, and what the area they make holds, which turns with them. */
@route("/")
@component("gott-gate")
@styles(base, links, choices, board)
export class GottGate extends LoomElement {
  @prop({ query: "v", sync: true }) accessor v = NEWEST;
  @prop({ query: "s", sync: true }) accessor s = "";
  @prop({ query: "w", sync: true }) accessor w = "";
  /** What of the area is listed, and where in it: 0 for the field, or a floor. Nothing is the statue, and the last floor. */
  @prop({ query: "l", sync: true }) accessor l = "";
  @prop({ query: "f", sync: true }) accessor f = "";
  @reactive accessor volume: Volume | null = null;
  #games: Volume[] = [];
  /** The words under the marks while the reels turn. */
  @reactive accessor live: Address | null = null;
  /** What is typed on the line. */
  @reactive accessor typed = "";

  @mount
  begin() {
    void this.load();
  }

  @watch("v")
  async load() {
    this.#games = await loadGames();
    this.live = null;
    this.volume = this.#games[VOLUMES.findIndex((v) => v.id === this.v)] ?? this.#games.at(-1)!;
  }

  /** The server asked for, or the last the volume opens. */
  server(volume: Volume): number {
    const { servers } = volume.tables;
    return servers.find((s) => this.s !== "" && s.id === Number(this.s))?.id ?? servers[servers.length - 1].id;
  }

  address(volume: Volume): Address {
    const asked = parse(this.w);
    if (asked && volume.area(0, asked)) return asked;
    const given = (slot: number) => this.words(volume, slot);
    return WORDS.map((text, slot) => (given(slot).find((w) => w.text === text) ?? given(slot)[0]).id) as Address;
  }

  /** The words of a slot the volume gives, and one it does not if the address has it. */
  words(volume: Volume, slot: number): Word[] {
    const asked = parse(this.w)?.[slot];
    return volume.tables.words
      .filter((w) => w.slot === "ABC"[slot] && (w.held !== null || w.id === asked))
      .sort((a, b) => a.text.localeCompare(b.text));
  }

  passed(slot: number, word: number, kept: Address) {
    const now = this.live ?? kept;
    if (now[slot] !== word) this.live = now.map((id, i) => (i === slot ? word : id)) as Address;
  }

  rested(slot: number, word: number, kept: Address) {
    if (kept[slot] !== word) this.w = kept.map((id, i) => (i === slot ? word : id)).join(".");
  }

  hits(volume: Volume): Heard {
    const slots = [0, 1, 2].map((slot) => this.words(volume, slot));
    return hear(volume, slots, plain(this.typed));
  }

  /** Rolls to a word that was found, or to all that what is typed means. */
  take(volume: Volume, word?: Word) {
    const { server, meant } = this.hits(volume);
    const taken = meant.map((w, slot) => (word?.slot === "ABC"[slot] ? word : w));
    if (!taken.some(Boolean)) return;
    const words = this.address(volume).map((id, slot) => taken[slot]?.id ?? id) as Address;
    this.w = words.join(".");
    // A whole address with no server to it is the story's, if the story has one by it.
    const on = server ?? (meant.every(Boolean) && meant.length === 3 ? volume.home(words)?.server : null);
    if (on != null) this.s = String(on);
    this.typed = "";
  }

  /** The three reels, or what was found in the place of each. */
  slots(volume: Volume, kept: Address) {
    const name = volume.tables.volume;
    if (plain(this.typed)) {
      const { slots, meant } = this.hits(volume);
      if (!slots.some((words) => words.length)) return this.missing(volume);
      return slots.map((words, slot) => (
        <gott-reel
          loom-key={`found${slot}`}
          look="match"
          label={`${SLOTS[slot]}s with it`}
          rows={lines(words.map((w) => ({ id: w.id, lit: w === meant[slot], text: [w.text] })))}
          choose={(id: number) => this.take(volume, volume.words.get(id))}
        ></gott-reel>
      ));
    }
    return kept.map((id, slot) => {
      const words = this.words(volume, slot);
      return (
        <gott-reel
          loom-key={`${name}${slot}`}
          look="word"
          label={SLOTS[slot]}
          rows={lines(words.map((w) => ({ id: w.id, text: [w.text] })))}
          index={words.findIndex((w) => w.id === id)}
          pass={(word: number) => this.passed(slot, word, this.address(volume))}
          rest={(word: number) => this.rested(slot, word, this.address(volume))}
        ></gott-reel>
      );
    });
  }

  missing(volume: Volume) {
    const { words, volume: id } = volume.tables;
    const later = wordsWith(words.filter((w) => w.held === null), plain(this.typed)).map((w) => w.text);
    return (
      <p class="nothing" loom-key="missing">
        {later.length
          ? `${later.slice(0, 5).join(", ")}: not in ${called(id)} yet. A later volume gives ${later.length > 1 ? "them" : "it"}.`
          : `${called(id)} has no such keyword.`}
      </p>
    );
  }

  /** From the line into the first list that has something. */
  down() {
    const reels = [...this.shadowRoot!.querySelectorAll<GottReel>("gott-reel")];
    reels.find((reel) => reel.rows.length)?.focus();
  }

  spin(volume: Volume) {
    this.w = [0, 1, 2]
      .map((slot) => this.words(volume, slot))
      .map((words) => words[Math.floor(Math.random() * words.length)].id)
      .join(".");
  }

  get shown(): Shown {
    return SHOWN.find((id) => id === this.l) ?? "statue";
  }

  /** Lists something else. */
  show(shown: Shown) {
    this.l = shown === "statue" ? "" : shown;
  }

  /** Goes to a place in the area, and to a list of what is there. */
  go(volume: Volume, area: Area, floor: number) {
    const shown = listAt(volume, area, this.shown, floor);
    if (!shown) return;
    this.f = String(floor);
    this.show(shown);
  }

  /** What the story has put in the statue, where it leaves nothing to chance. */
  set(volume: Volume, area: Area): number | null {
    const { first } = volume.treasure(area);
    return this.shown === "statue" && area.statue === "gott" && first.length === 1 ? first[0] : null;
  }

  /** The list that is drawn from, with those marked that can come. */
  list(volume: Volume, area: Area, floor: number): Rows {
    const { items, foes } = volume.tables;
    const { shown } = this;
    const set = this.set(volume, area);
    if (set !== null) return lines([{ id: set, lit: true, text: ["", items[set].name, kindOf(items[set])] }]);
    if (shown === "foes") {
      const list = volume.foeList(area);
      const at = volume.foePlace(area, floor);
      return {
        length: list.length,
        line: (i) => {
          const id = list[i];
          return { id, lit: i >= at && i < at + 3, text: [String(i), foes[id].name, `level ${foes[id].level}`] };
        },
      };
    }
    const list = volume.list(area, shown);
    const at = volume.place(area, floor);
    return {
      length: list.length,
      line: (i) => {
        const item = items[list[i]];
        const lit = i >= Math.min(at, LAST_PLACE) && i < at + 5;
        return { id: list[i], lit, text: [String(i), item?.name ?? "Nothing", item ? kindOf(item) : ""] };
      },
    };
  }

  /** The field, or the lake, and the floors, to be drawn. */
  sights(volume: Volume, area: Area, dungeon: Floor[]): Sight[] {
    const lake = volume.lake(area);
    const portals = fieldPortals(area);
    const field = lake
      ? { id: 0, name: "Lake", says: told(lake), floor: lake, portals: 0 }
      : { id: 0, name: "Field", says: [portals ? `${portals} portals` : area.story?.ownMap ? "the story's" : "no portals"], floor: null, portals };
    const all = [field, ...dungeon.map((floor, i) => ({ id: i + 1, name: `Floor ${i + 1}`, says: told(floor), floor, portals: 0 }))];
    return all.map((sight) => ({ ...sight, open: listAt(volume, area, this.shown, sight.id) !== null }));
  }

  update() {
    const volume = this.volume;
    if (!volume) return;
    const { tables } = volume;
    const server = this.server(volume);
    const kept = this.address(volume);
    const area = volume.area(server, this.live ?? kept)!;
    flood(volume.area(server, kept)!.element);
    const v = this.v === NEWEST ? "" : this.v;
    const { shown } = this;
    const none = bare(volume, area, shown);
    const floor = placeOf(volume, area, shown, this.f === "" ? area.floors : Number(this.f)) ?? area.floors;
    const at = shown === "foes" ? volume.foePlace(area, floor) + 1 : volume.place(area, floor) + 2;
    const rows = none ? lines([]) : this.list(volume, area, floor);
    const index = this.set(volume, area) === null ? Math.min(at, Math.max(rows.length - 1, 0)) : 0;
    const dungeon = volume.dungeon(area);
    const about = facts(volume, area, dungeon);
    const home = area.story ? null : volume.home(area.words);
    const open = (line: number) => void app.get(LoomRouter).go(to("/find", { v, i: namesOf(this.#games).spelt(line), from: shown === "statue" ? "" : shown }));
    const find = (code: number) => open(shown === "foes" ? foeLine(code) : code);
    const row = (name: string, says: unknown) => (says ? [<dt>{name}</dt>, <dd>{says}</dd>] : null);
    return (
      <>
        <gott-header
          asks="What is in this area?"
          volume={tables.volume}
          server={server}
          servers={tables.servers}
          other={to("/find", { v })}
          called="Start from an item or a foe"
          pickVolume={(id: string) => (this.v = id)}
          pickServer={(id: number) => (this.s = String(id))}
          spin={() => this.spin(volume)}
        ></gott-header>
        <main class={none ? "board bare" : "board"}>
          <gott-field
            class="keywords"
            loom-key="line"
            label="Find a keyword"
            text={this.typed}
            typed={(text: string) => (this.typed = text)}
            enter={() => this.take(volume)}
            down={() => this.down()}
          ></gott-field>
          <div class="choose shown" role="group" aria-label="What is listed" loom-key="shown">
            {SHOWN.map((id) => (
              <button aria-pressed={String(id === shown)} onClick={() => this.show(id)}>
                {SAYS[id]}
              </button>
            ))}
          </div>
          {this.slots(volume, kept)}
          <gott-reel
            loom-key="treasure"
            look="treasure"
            label={shown === "foes" ? "The area's foes, from weak to strong" : "The area's list, from weak to strong"}
            rows={rows}
            index={index}
            choose={find}
          ></gott-reel>
          {none ? (
            <p class="none" loom-key="none">
              {none.says}
            </p>
          ) : null}
          <div class="terms" loom-key="terms">
            {(none ? [none.term] : sum(volume, area, shown, floor)).map(({ sign, number, why, from }) => term(sign, number, why, from))}
          </div>
          <div class="foot last" loom-key="last">
            {none ? null : [this.total(volume, area, floor), <section>{[this.repeats(volume, area, floor), this.more(volume, area, floor, open)]}</section>]}
          </div>
          <gott-plan
            loom-key="plan"
            class={dungeon.length ? "drawn" : ""}
            sights={this.sights(volume, area, dungeon)}
            at={floor}
            pick={(id: number) => this.go(volume, area, id)}
          ></gott-plan>
          <div class="below" loom-key="where">
            <dl class="facts">
              {home ? this.elsewhere(volume, server, home.server) : null}
              {row("Games", when(this.#games, server, area.words))}
              {row("Area", about.gate)}
              {row("Gate", about.locks)}
              {row("Field", about.field)}
              {row("Dungeon", about.dungeon)}
              {area.statue === "none" ? null : row("Statue", `${statue(volume, area)}.`)}
              {row("Weapons", about.weapons)}
              {row("Food", about.food)}
              {row("Spring", about.spring)}
            </dl>
            <p class="note">
              Turn a reel, or click it and type. An unofficial fan tool for the four .hack games on the PlayStation 2, not
              affiliated with Bandai Namco or CyberConnect2.{" "}
              <a class="link" href="https://github.com/Toyz/gott">
                Source and data
              </a>
            </p>
          </div>
        </main>
      </>
    );
  }

  /** What the sum comes to. */
  total(volume: Volume, area: Area, floor: number) {
    const { shown } = this;
    const list = `the list for ${volume.tables.elements[area.element]} areas`;
    if (shown === "foes") {
      const at = volume.foePlace(area, floor);
      const last = Math.min(at + 2, volume.foeList(area).length - 1);
      return term("=", at, at === last ? `Only ${at} comes` : `${at} to ${last} come`, area.story ? "the story's list" : list);
    }
    const place = volume.place(area, floor);
    if (this.set(volume, area) !== null) return term("=", place, "only for what comes with it", "the story has set the rest");
    return term("=", place, draws(place), list);
  }

  /** The words are known for a place of the story, and that is on another server. */
  elsewhere(volume: Volume, here: number, there: number) {
    const name = (id: number) => {
      const { symbol, name } = volume.tables.servers.find((s) => s.id === id)!;
      return `${symbol} ${name}`;
    };
    return [
      <dt>Story</dt>,
      <dd>
        The story's area by this name is on{" "}
        <button class="link" onClick={() => (this.s = String(there))}>
          {name(there)}
        </button>
        . On {name(here)} it is an ordinary one.
      </dd>,
    ];
  }

  /** That something is more than once among the five; past the end of the list the sum says so. */
  repeats(volume: Volume, area: Area, floor: number) {
    const { shown } = this;
    if (shown === "foes" || this.set(volume, area) !== null || volume.place(area, floor) + 4 > LAST_PLACE) return null;
    const says = again(volume, volume.draws(area, shown, floor));
    return says ? <p>{says}</p> : null;
  }

  /** What there is to say of what is listed. */
  more(volume: Volume, area: Area, floor: number, open: (line: number) => void) {
    const { items, foes } = volume.tables;
    const link = (code: number, after = "") => (
      <span class="kept">
        <button class="link" onClick={() => open(code)}>
          {items[code]?.name}
        </button>
        {after}
      </span>
    );
    const listed = (codes: number[]) =>
      codes.map((code, i) => (
        <>
          {i ? (i === codes.length - 1 ? " and " : " ") : ""}
          {link(code, i < codes.length - 2 ? "," : "")}
        </>
      ));
    const lists = (shown: Shown, says: string) => (
      <button class="link" onClick={() => this.show(shown)}>
        {says}
      </button>
    );
    const fromPortals = "1 portal in 8 has one in place of foes, and 1 foe in 4 of those from a portal leaves one";
    switch (this.shown) {
      case "statue":
        return <p>With it come two of {listed([...new Set(volume.treasure(area).extras)])}.</p>;
      case "boxes":
        return [
          <p>7 boxes in 8 have one of these, the eighth one of the {lists("trapped", "trapped boxes")}.</p>,
          floor || area.fieldType === LAKE ? <p>The rooms' own boxes, and those from portals: {fromPortals}.</p> : <p>In a field they come from portals: {fromPortals}.</p>,
        ];
      case "trapped":
        return [
          <p>What a trapped box has once it is disarmed, and 1 in 8 of the {lists("boxes", "others")}. With its trap set off it has {listed([...new Set(volume.draws(area, "sprung", floor))])}.</p>,
          <p>Half the boxes from portals are trapped, and none of the rooms' own.</p>,
        ];
      case "breakables":
        return <p>1 in 3 of the barrels, jars and what else can be broken has one of these, the others nothing. They stand in the rooms of the dungeon, and are there again each time one comes in.</p>;
      case "foes":
        return [
          ...[...new Set(volume.foes(area, floor))].map((id) => {
            const { name, hp, protect, elements, drains } = foes[id];
            const given = [...new Set(drains)].map((code) => [code, DRAINS.reduce((n, of, i) => (drains[i] === code ? n + of : n), 0)]);
            return (
              <p>
                {name}: {hp.toLocaleString("en")} HP{protect ? `, Protect ${protect.toLocaleString("en")}` : ""}, {against(volume, elements)}. Data Drain
                gives {given.map(([code, of], i) => [link(code), ` ${of}%${i < given.length - 1 ? ", " : "."}`])}
              </p>
            );
          }),
          <p>Those are the chances with no infection. The more of it Kite has, the likelier the second and the third item.</p>,
        ];
    }
  }
}

const term = (sign: string, number: number, why: string, from: string) => (
  <div class="term">
    <i>{sign}</i>
    <b>{number}</b>
    <span>{why}</span>
    <small>{from}</small>
  </div>
);
