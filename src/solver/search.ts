import { type Area, LAST_PLACE, Volume, ZEIT_WORD, byPriority, heldWeather } from "./area";
import type { Address, Word } from "./types";

export interface Query {
  server: number;
  /** The codes any of which will do. */
  items: ReadonlySet<number>;
  /** Words to do without: an address is made of the others alone. */
  without?: ReadonlySet<number>;
  /** The most floors, and the strongest foe on the last. */
  maxFloors?: number;
  maxFoeLevel?: number;
}

export interface Found {
  words: Address;
  /** How many of the five draws of the first item give it. */
  first: number;
  /** The chance of one of them at least among the three items, 0 to 1. */
  chance: number;
  floors: number;
  foeLevel: number;
}

/** What the search needs of an address, in one number. */
const PLACE_BITS = 8;
const FOES_BITS = 8;
const FLOOR_BITS = 4;
/** No statue there, or a Zeit statue. */
const NOTHING = 0xffffffff;

/**
 * Every address of a volume, worked out once: about a million. A server changes
 * nothing of it but in the story's own areas, which the search asks for one by one.
 */
export class Atlas {
  readonly #slots: Word[][];
  readonly #made: Uint32Array;

  constructor(readonly volume: Volume) {
    const { words } = volume.tables;
    this.#slots = ["A", "B", "C"].map((slot) => words.filter((w) => w.slot === slot));
    this.#made = this.#work();
  }

  get size(): number {
    return this.#made.length;
  }

  #work(): Uint32Array {
    const { springDungeon, dungeonSizes, elementOf } = this.volume.tables;
    const [A, B, C] = this.#slots;
    const made = new Uint32Array(A.length * B.length * C.length);
    let at = 0;
    for (const a of A) {
      for (const b of B) {
        for (const c of C) {
          const [low, mid, high] = byPriority([a, b, c]).map((w) => w.sets);
          // The draws of `fromSeed`, written out: this runs a million times.
          let s = (a.id * 1_000_000 + b.id * 1_000 + c.id) >>> 0;
          const next = () => (s = ((Math.imul(s, 109) + 1021) >>> 0) % 0xfffffffe);
          for (let i = 0; i < 4; i++) next();
          const seedType = next() % 11;
          const seedWeather = heldWeather(seedType, next() % 10);
          const seedSize = (next() % 10) + 1;
          next();
          next();
          const seedLevel = (next() % 5) + 1;
          const seedFoes = (next() % 20) - 9;
          const seedTreasure = (next() % 20) - 9;

          const type = high.fieldType ?? mid.fieldType ?? low.fieldType ?? seedType;
          const weather = heldWeather(type, high.weather ?? mid.weather ?? low.weather ?? seedWeather);
          const size = high.dungeonSize ?? mid.dungeonSize ?? low.dungeonSize ?? seedSize;
          const level = high.areaLevel ?? mid.areaLevel ?? low.areaLevel ?? seedLevel;
          const foes = high.enemyOffset ?? mid.enemyOffset ?? low.enemyOffset ?? seedFoes;
          const treasure = high.treasureOffset ?? mid.treasureOffset ?? low.treasureOffset ?? seedTreasure;
          const floors = dungeonSizes[size >= dungeonSizes.length ? 1 : size][0];
          const base = 25 * (level - 1) + 10 + floors;
          made[at++] =
            springDungeon[type] || a.id === ZEIT_WORD
              ? NOTHING
              : pack(base + treasure, Math.max(base + foes, floors), floors, elementOf[type][weather]);
        }
      }
    }
    return made;
  }

  /** The addresses that can give one of the items, the likeliest and shortest first. */
  find(query: Query): Found[] {
    const { tables } = this.volume;
    const { server, items, without, maxFloors = Infinity, maxFoeLevel = Infinity } = query;
    const [A, B, C] = this.#slots;
    // How many of the five draws from each place on hit.
    const hits = (list: number[]) =>
      Uint8Array.from({ length: 256 }, (_, place) => {
        let n = 0;
        for (let i = 0; i < 5; i++) if (items.has(list[Math.min(place + i, LAST_PLACE)])) n++;
        return n;
      });
    const first = tables.statue.first[server].map(hits);
    const extras = hits(tables.statue.extras[server]);
    const foeLevels = tables.foeLevels[server];
    const found: Found[] = [];
    let at = 0;
    for (const a of A) {
      if (without?.has(a.id)) {
        at += B.length * C.length;
        continue;
      }
      for (const b of B) {
        if (without?.has(b.id)) {
          at += C.length;
          continue;
        }
        for (const c of C) {
          const made = this.#made[at++];
          if (made === NOTHING || without?.has(c.id)) continue;
          const { place, foes, floors, element } = unpack(made);
          const [n, m] = [first[element][place], extras[place]];
          if ((n === 0 && m === 0) || floors > maxFloors) continue;
          const foeLevel = foeLevels[element][Math.min(foes, foeLevels[element].length - 1)];
          if (foeLevel > maxFoeLevel) continue;
          found.push({ words: [a.id, b.id, c.id], first: n, chance: chanceOf(n / 5, m), floors, foeLevel });
        }
      }
    }
    return this.#withStories(query, found).sort(
      (x, y) => y.chance - x.chance || x.floors - y.floors || x.foeLevel - y.foeLevel,
    );
  }

  /** The server's story areas are not what their words make elsewhere: asked for one by one. */
  #withStories({ server, items, without, maxFloors = Infinity, maxFoeLevel = Infinity }: Query, found: Found[]): Found[] {
    const story = new Map<string, Area>();
    for (const s of this.volume.tables.stories) {
      if (s.server !== server) continue;
      const area = this.volume.area(server, s.words);
      if (area) story.set(area.words.join(), area);
    }
    const kept = found.filter((f) => !this.volume.story(server, f.words));
    for (const area of story.values()) {
      if (area.statue !== "gott" || area.words.some((id) => without?.has(id))) continue;
      if (area.floors > maxFloors || area.foeLevelBelow > maxFoeLevel) continue;
      const { first, extras } = this.volume.treasure(area);
      const n = first.filter((i) => items.has(i)).length;
      const m = extras.filter((i) => items.has(i)).length;
      if (n === 0 && m === 0) continue;
      kept.push({
        words: area.words,
        first: n,
        chance: chanceOf(n / first.length, m),
        floors: area.floors,
        foeLevel: area.foeLevelBelow,
      });
    }
    return kept;
  }
}

/** One draw of the first item, and two of the extras of which `m` in five hit. */
const chanceOf = (first: number, m: number): number => 1 - (1 - first) * (1 - m / 5) ** 2;

const pack = (place: number, foes: number, floors: number, element: number): number =>
  ((((element << FLOOR_BITS) | floors) << (PLACE_BITS + FOES_BITS)) | (foes << PLACE_BITS) | place) >>> 0;

const unpack = (made: number) => ({
  place: made & 0xff,
  foes: (made >>> PLACE_BITS) & 0xff,
  floors: (made >>> (PLACE_BITS + FOES_BITS)) & 0xf,
  element: made >>> (PLACE_BITS + FOES_BITS + FLOOR_BITS),
});
