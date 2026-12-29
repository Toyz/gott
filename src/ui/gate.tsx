import { LoomElement, app, component, mount, prop, reactive, styles, watch } from "@toyz/loom";
import { LoomRouter, route } from "@toyz/loom/router";
import { type Address, type Area, LAST_PLACE, type Volume, type Word } from "../solver";
import { NEWEST, loadVolume } from "../state";
import { flood } from "../tokens";
import { FIELDS, type Term, floors, terms } from "./effects";
import "./header";
import { type Rows, lines } from "./reel";
import { base, board, kindOf, links, to } from "./shared";

/** What the page opens on: the area the .hack players asked about. */
const WORDS = ["Graceful", "Haunted", "Aqua Field"];

const parse = (text: string): Address | null => {
  const ids = text.split(".").map(Number);
  return ids.length === 3 && ids.every(Number.isInteger) ? (ids as Address) : null;
};

/** Three reels of words, and the treasure that turns with them. */
@route("/")
@component("gott-gate")
@styles(base, links, board)
export class GottGate extends LoomElement {
  @prop({ query: "v", sync: true }) accessor v = NEWEST;
  @prop({ query: "s", sync: true }) accessor s = "";
  @prop({ query: "w", sync: true }) accessor w = "";
  @reactive accessor volume: Volume | null = null;
  /** The words under the marks while the reels turn. */
  @reactive accessor live: Address | null = null;

  @mount
  begin() {
    void this.load();
  }

  @watch("v")
  async load() {
    const volume = await loadVolume(this.v);
    this.live = null;
    this.volume = volume;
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

  spin(volume: Volume) {
    this.w = [0, 1, 2]
      .map((slot) => this.words(volume, slot))
      .map((words) => words[Math.floor(Math.random() * words.length)].id)
      .join(".");
  }

  /** The list the statue draws from, with the five marked. */
  list(volume: Volume, area: Area): Rows {
    const { statue, items } = volume.tables;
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
    const gott = area.statue === "gott";
    const sum = gott ? terms(volume, area) : [];
    const find = (code: number) => void app.get(LoomRouter).go(to("/find", { v, s: server, i: code }));
    return (
      <>
        <gott-header
          title="What is in the statue?"
          volume={tables.volume}
          server={server}
          servers={tables.servers}
          other={to("/find", { v, s: this.s, i: gott ? tables.statue.first[server][area.element][Math.min(area.place + 2, LAST_PLACE)] : "" })}
          called="Start from an item"
          pickVolume={(id: string) => (this.v = id)}
          pickServer={(id: number) => (this.s = String(id))}
          spin={() => this.spin(volume)}
        ></gott-header>
        <main class="board">
          {kept.map((id, slot) => {
            const words = this.words(volume, slot);
            return (
              <gott-reel
                loom-key={`${tables.volume}${slot}`}
                look="word"
                label={["First keyword", "Second keyword", "Third keyword"][slot]}
                rows={lines(words.map((w) => ({ id: w.id, text: [w.text] })))}
                index={words.findIndex((w) => w.id === id)}
                pass={(word: number) => this.passed(slot, word, this.address(volume))}
                rest={(word: number) => this.rested(slot, word, this.address(volume))}
              ></gott-reel>
            );
          })}
          <gott-reel
            loom-key="treasure"
            look="treasure"
            label="The statue's list, from weak to strong"
            rows={gott ? this.list(volume, area) : lines([])}
            index={Math.min(area.place + 2, LAST_PLACE)}
            choose={find}
          ></gott-reel>
          {[0, 1, 2].map((slot) => (
            <div class="foot" loom-key={`foot${slot}`}>
              {sum.filter((t) => t.slot === slot).map(term)}
            </div>
          ))}
          <div class="foot last" loom-key="last">
            {sum.filter((t) => t.slot < 0).map(term)}
            {gott ? (
              <div>
                <b>= {Math.min(area.place, LAST_PLACE)}</b> {this.begins(area)}
              </div>
            ) : null}
            <section>{this.gives(volume, area, find)}</section>
          </div>
          <div class="below wide" loom-key="where">
            <p>
              {tables.elements[area.element]}. {FIELDS[area.fieldType]}, {floors(area.floors)}, foes up to level{" "}
              {Math.max(area.foeLevel, area.foeLevelBelow)}.
            </p>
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

  begins(area: Area): string {
    return area.place >= LAST_PLACE ? "the end of the list, so always the last" : "the first of five, all as likely";
  }

  gives(volume: Volume, area: Area, find: (code: number) => void) {
    if (area.statue === "zeit") return <p>Chronicling puts a Zeit statue here, a race against the clock with prizes of its own.</p>;
    if (area.statue === "none") return <p>This area has no Gott statue.</p>;
    const { items } = volume.tables;
    const { first, extras } = volume.treasure(area);
    const link = (code: number) => (
      <button class="link" onClick={() => find(code)}>
        {items[code]?.name}
      </button>
    );
    const more = [...new Set(extras)];
    return (
      <>
        {first.length === 1 ? <p>Here the story has put {link(first[0])} in it.</p> : null}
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

const term = (t: Term) => (
  <div>
    <b>{t.sum}</b> {t.why}
  </div>
);
