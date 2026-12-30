import { LoomElement, app, component, mount, prop, reactive, styles, watch } from "@toyz/loom";
import { LoomRouter, route } from "@toyz/loom/router";
import { type Address, type Area, type Heard, LAST_PLACE, type Volume, type Word, hear, plain, wordsWith } from "../solver";
import { NEWEST, VOLUMES, called, loadGames } from "../state";
import { flood } from "../tokens";
import { bare, draws, facts, statue, sum, when } from "./effects";
import "./field";
import "./header";
import { type GottReel, type Rows, lines } from "./reel";
import { base, board, kindOf, links, to } from "./shared";

/** What the page opens on: the area the .hack players asked about. */
const WORDS = ["Graceful", "Haunted", "Aqua Field"];

const parse = (text: string): Address | null => {
  const ids = text.split(".").map(Number);
  return ids.length === 3 && ids.every(Number.isInteger) ? (ids as Address) : null;
};

const SLOTS = ["First keyword", "Second keyword", "Third keyword"];

/** Three reels of words, and the treasure that turns with them. */
@route("/")
@component("gott-gate")
@styles(base, links, board)
export class GottGate extends LoomElement {
  @prop({ query: "v", sync: true }) accessor v = NEWEST;
  @prop({ query: "s", sync: true }) accessor s = "";
  @prop({ query: "w", sync: true }) accessor w = "";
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

  /** What the story has put in the statue, where it leaves nothing to chance. */
  set(volume: Volume, area: Area): number | null {
    const { first } = volume.treasure(area);
    return area.statue === "gott" && first.length === 1 ? first[0] : null;
  }

  /** The list the statue draws from, with the five marked. */
  list(volume: Volume, area: Area): Rows {
    const { statue, items } = volume.tables;
    const set = this.set(volume, area);
    if (set !== null) return lines([{ id: set, lit: true, text: ["", items[set].name, kindOf(items[set])] }]);
    const list = statue.first[area.server][area.element];
    return {
      length: list.length,
      line: (i) => {
        const item = items[list[i]];
        const lit = i >= Math.min(area.place, LAST_PLACE) && i < area.place + 5;
        return { id: list[i], lit, text: [String(i), item?.name ?? "Nothing", item ? kindOf(item) : ""] };
      },
    };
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
    const none = bare(volume, area);
    const about = facts(volume, area);
    const home = area.story ? null : volume.home(area.words);
    const find = (code: number) => void app.get(LoomRouter).go(to("/find", { v, i: code }));
    return (
      <>
        <gott-header
          asks="What is in the statue?"
          volume={tables.volume}
          server={server}
          servers={tables.servers}
          other={to("/find", { v, i: none ? "" : tables.statue.first[server][area.element][Math.min(area.place + 2, LAST_PLACE)] })}
          called="Start from an item"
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
          {this.slots(volume, kept)}
          <gott-reel
            loom-key="treasure"
            look="treasure"
            label="The statue's list, from weak to strong"
            rows={none ? lines([]) : this.list(volume, area)}
            index={this.set(volume, area) === null ? Math.min(area.place + 2, LAST_PLACE) : 0}
            choose={find}
          ></gott-reel>
          {none ? (
            <p class="none" loom-key="none">
              {none.says}
            </p>
          ) : null}
          <div class="terms" loom-key="terms">
            {(none ? [none.term] : sum(volume, area)).map(({ sign, number, why, from }) => term(sign, number, why, from))}
          </div>
          <div class="foot last" loom-key="last">
            {none
              ? null
              : [
                  this.set(volume, area) === null
                    ? term("=", area.place, draws(area), `the list of ${tables.elements[area.element]}`)
                    : term("=", area.place, "only for what comes with it", "the story has set the rest"),
                  <section>{this.gives(volume, area, find)}</section>,
                ]}
          </div>
          <div class="below" loom-key="where">
            <dl class="facts">
              {home ? this.elsewhere(volume, server, home.server) : null}
              <dt>Games</dt>
              <dd>{when(this.#games, server, area.words)}</dd>
              <dt>Area</dt>
              <dd>{about.gate}</dd>
              {about.locks ? [<dt>Gate</dt>, <dd>{about.locks}</dd>] : null}
              <dt>Field</dt>
              <dd>{about.field}</dd>
              <dt>Dungeon</dt>
              <dd>{about.dungeon}</dd>
              {area.statue === "none" ? null : [<dt>Statue</dt>, <dd>{statue(area)}.</dd>]}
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

  gives(volume: Volume, area: Area, find: (code: number) => void) {
    const { items } = volume.tables;
    const { extras } = volume.treasure(area);
    const link = (code: number) => (
      <button class="link" onClick={() => find(code)}>
        {items[code]?.name}
      </button>
    );
    const more = [...new Set(extras)];
    return (
      <>
        <p>
          With it come two of{" "}
          {more.map((code, i) => (
            <>
              {i ? (i === more.length - 1 ? " and " : ", ") : ""}
              {link(code)}
            </>
          ))}
          .
        </p>
      </>
    );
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
