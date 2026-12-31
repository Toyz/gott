import { type Area, LAKE, LAST_PLACE, Volume, ZEIT_WORD, byPriority, heldWeather } from "./area";
import type { Address, Word } from "./types";

/** What an item is looked for in: the statue, with the two that come with it, one of the other lists, the foes to drain it from, or the food that lies about. */
export type Source = "statue" | "boxes" | "trapped" | "breakables" | "foes" | "food";

export interface Query {
  from: Source;
  /** The servers any of which will do. */
  servers: readonly number[];
  /** The codes of the items any of which will do. */
  items: ReadonlySet<number>;
  /** Of the foes, those that will do whatever is drained from them. */
  foes?: ReadonlySet<number>;
  /** Words to do without: an address is made of the others alone. */
  without?: ReadonlySet<number>;
  /** Words an address must have one of. */
  needs?: ReadonlySet<number>;
  /** The deepest floor to go down to, and the strongest foe there. */
  maxFloor?: number;
  maxFoeLevel?: number;
  /** A number from 0 to 3 that all it finds is given. */
  game?: number;
}

export interface Found {
  game: number;
  server: number;
  words: Address;
  /** The chance of a draw to be one of them, 0 to 1: of the statue's three items together, of a box, or of a foe that comes. */
  chance: number;
  /** Where that is, the first of the best places: 0 the field, or its floor. */
  floor: number;
  /** The strongest foe there. */
  foeLevel: number;
}

/**
 * What a search found, the likeliest first, then the earliest game's, the nearest and the safest. There can
 * be millions, so each is one number, and an address only when it is asked for. From the top of the number
 * down: the chance that it is none of them in 375ths, game, floor, foes, server, and the address's place
 * among all.
 */
export class Finds {
  constructor(
    readonly slots: Word[][],
    readonly packed: Float64Array,
  ) {}

  get length(): number {
    return this.packed.length;
  }

  at(i: number): Found {
    const all = this.packed[i];
    const [, B, C] = this.slots;
    const at = all % ADDRESSES;
    const how = Math.floor(all / ADDRESSES);
    const place = [Math.floor(at / (B.length * C.length)), Math.floor(at / C.length) % B.length, at % C.length];
    return {
      game: (how >>> 15) & 3,
      server: how & 7,
      words: place.map((n, slot) => this.slots[slot][n].id) as Address,
      chance: 1 - (how >>> 17) / MISS,
      floor: (how >>> 11) & 0xf,
      foeLevel: (how >>> 3) & 0xff,
    };
  }

  /** The same for those that differ in nothing but their words. */
  kind(i: number): number {
    return Math.floor(this.packed[i] / ADDRESSES);
  }

  /** Those with a word of each of the sets. */
  having(sets: ReadonlySet<number>[]): Finds {
    if (!sets.length) return this;
    const [A, B, C] = this.slots;
    // For each word the sets it is in, a bit each.
    const bits = this.slots.map((words) => words.map((w) => sets.reduce((n, ids, k) => (ids.has(w.id) ? n | (1 << k) : n), 0)));
    const want = 2 ** sets.length - 1;
    const pair = B.length * C.length;
    const mask = new Uint8Array(A.length * pair);
    bits[0].forEach((a, i) =>
      bits[1].forEach((b, j) =>
        bits[2].forEach((c, k) => {
          if ((a | b | c) === want) mask[i * pair + j * C.length + k] = 1;
        }),
      ),
    );
    return new Finds(this.slots, this.packed.filter((all) => mask[all % ADDRESSES] === 1));
  }

  *[Symbol.iterator](): Generator<Found> {
    for (let i = 0; i < this.length; i++) yield this.at(i);
  }
}

/** More than a volume has addresses. */
const ADDRESSES = 2 ** 21;
/** A chance is of so many: a draw of five and two more, or one of three foes. */
const MISS = 375;

/** One draw of the first item of which `n` in five hit, and two of the extras of which `m` do: how many of all miss. */
const misses = (n: number, m: number): number => 3 * (5 - n) * (5 - m) ** 2;
/** The same for one draw of so many. */
const missing = (n: number, of: number): number => (MISS * (of - n)) / of;

const packed = (miss: number, game: number, floor: number, foeLevel: number, server: number, at: number): number =>
  ((miss << 17) | (game << 15) | (floor << 11) | (foeLevel << 3) | server) * ADDRESSES + at;

/** The most places an area can be along a list. */
const PLACES = 256;

/** By element, whether any area begins at a place of its lists. */
type Reach = Record<"statue" | "boxes" | "breakables" | "foes", Uint8Array[]>;

/**
 * Every address of a volume, worked out once: about a million. A server changes
 * nothing of it but in the story's own areas, which the search asks for one by one.
 */
export class Atlas {
  /** What was worked out by what it was worked out from: the four games have the same. */
  static readonly #worked = new Map<string, Uint32Array>();
  readonly slots: Word[][];
  readonly #made: Uint32Array;
  #reached: Reach | null = null;

  constructor(readonly volume: Volume) {
    const { words, dungeonSizes, elementOf } = volume.tables;
    this.slots = ["A", "B", "C"].map((slot) => words.filter((w) => w.slot === slot));
    const from = JSON.stringify([words.map((w) => [w.id, w.slot, w.priority, w.sets]), dungeonSizes, elementOf]);
    this.#made = Atlas.#worked.get(from) ?? this.#work();
    Atlas.#worked.set(from, this.#made);
  }

  get size(): number {
    return this.#made.length;
  }

  #work(): Uint32Array {
    const { dungeonSizes, elementOf } = this.volume.tables;
    const [A, B, C] = this.slots;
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
          const floors = a.id === ZEIT_WORD ? 4 : dungeonSizes[size >= dungeonSizes.length ? 1 : size][0];
          const base = 25 * (level - 1) + 10;
          made[at++] = pack(base + treasure, Math.max(base + foes, 0), floors, elementOf[type][weather], type);
        }
      }
    }
    return made;
  }

  /** The addresses that can give one of the items. */
  find(query: Query): Finds {
    return together([[this, query]]);
  }

  /** Those of one server, put into `into` in no order. Gives back how many. */
  collect(server: number, query: Query, into: Float64Array): number {
    const { volume } = this;
    const { without, needs, maxFloor = Infinity, maxFoeLevel = Infinity, game = 0 } = query;
    const [A, B, C] = this.slots;
    const { miss, some, levels } = this.#asked(server, query);
    const { infection } = volume;
    const { from } = query;
    const stories = this.#stories(server);
    const lacks = (...words: number[]) => needs !== undefined && !words.some((id) => needs.has(id));
    let n = 0;
    let at = -1;
    for (const a of A) {
      if (without?.has(a.id) || (from === "statue" && a.id === ZEIT_WORD)) {
        at += B.length * C.length;
        continue;
      }
      for (const b of B) {
        if (without?.has(b.id)) {
          at += C.length;
          continue;
        }
        const short = lacks(a.id, b.id);
        for (const c of C) {
          const made = this.#made[++at];
          const element = (made >>> 19) & 7;
          const type = made >>> 22;
          const foes = (made >>> 8) & 0xff;
          // Food goes by the kind of field, the foes by their own place, all else by the treasure's.
          const base = from === "food" ? 0 : from === "foes" ? foes : made & 0xff;
          const of = from === "food" ? type : element;
          if (!some[of][base] || (short && lacks(c.id)) || without?.has(c.id)) continue;
          const lake = type === LAKE;
          const floors = (made >>> 16) & 7;
          // The best of its places, and of those as good the first.
          let [best, where, level] = [MISS, 0, 0];
          for (let floor = from === "statue" ? floors : from === "breakables" ? 1 : 0; floor <= floors && floor <= maxFloor; floor++) {
            const down = floor || (lake ? 1 : 0);
            const place = foes + (floor || infection ? down : 0);
            const misses = miss[of][from === "foes" ? place : from === "food" ? Math.min(floor, 1) : base + down];
            if (misses >= best || levels[element][place] > maxFoeLevel) continue;
            [best, where, level] = [misses, floor, levels[element][place]];
          }
          if (best < MISS && !stories.has(at)) into[n++] = packed(best, game, where, level, server, at);
        }
      }
    }
    for (const [at, area] of stories) {
      if (area.words.some((id) => without?.has(id)) || lacks(...area.words)) continue;
      let [best, where, level] = [MISS, 0, 0];
      for (let floor = 0; floor <= area.floors && floor <= maxFloor; floor++) {
        const misses = this.#missesOf(area, floor, query);
        const strongest = volume.strongest(area, floor);
        if (misses < best && strongest <= maxFoeLevel) [best, where, level] = [misses, floor, strongest];
      }
      if (best < MISS) into[n++] = packed(best, game, where, level, server, at);
    }
    return n;
  }

  /**
   * All there is on a server by what it is from, in areas whose words the volume gives: the codes of items, for the foes
   * their own numbers. The first places of a list and its last can be out of every area's reach.
   */
  offers(server: number, from: Source): Set<number> {
    const { volume } = this;
    const { tables } = volume;
    const { foods, elements } = tables;
    const reach = this.#reach();
    const at = (lists: number[][], reached: Uint8Array[], of: (list: number[], place: number) => number[]) =>
      lists.flatMap((list, n) => [...reached[n]].flatMap((there, place) => (there ? of(list, place) : [])));
    const five = (list: number[], place: number) => Array.from({ length: 5 }, (_, i) => list[Math.min(place + i, LAST_PLACE)]);
    const areas = tables.stories
      .filter((s) => s.server === server)
      .map((s) => volume.area(server, s.words)!)
      .flatMap((area) => Array.from({ length: area.floors + 1 }, (_, floor) => ({ area, floor })));
    switch (from) {
      case "foes":
        return new Set([
          ...at(tables.foeLists[server].slice(0, elements.length), reach.foes, (list, place) => volume.three(list, place)),
          ...areas.flatMap(({ area, floor }) => (volume.open(area, floor) ? volume.foes(area, floor) : [])),
        ]);
      case "food": {
        const theirs = areas.map(({ area, floor }) => volume.foods(area)[floor ? "dungeon" : "field"]);
        return new Set([...foods.field, ...foods.dungeon, foods.lake, ...theirs].filter((code) => code !== null));
      }
      case "statue": {
        const { first, extras } = tables.statue;
        const set = areas.flatMap(({ area, floor }) => {
          const { first, extras } = volume.treasure(area);
          return volume.gives(area, from, floor) ? [...first, ...extras] : [];
        });
        return new Set([...at(first[server], reach.statue, five), ...at(first[server].map(() => extras[server]), reach.statue, five), ...set]);
      }
      default: {
        const set = areas.flatMap(({ area, floor }) => (volume.gives(area, from, floor) ? volume.draws(area, from, floor) : []));
        return new Set([...at(tables[from][server], from === "breakables" ? reach.breakables : reach.boxes, five), ...set]);
      }
    }
  }

  #reach(): Reach {
    if (this.#reached) return this.#reached;
    const { elements } = this.volume.tables;
    const none = () => elements.map(() => new Uint8Array(PLACES));
    const all = { statue: none(), boxes: none(), breakables: none(), foes: none() };
    const [A, B, C] = this.slots.map((words) => words.map((w) => w.held !== null));
    let at = -1;
    A.forEach((a, n) => {
      const statue = this.slots[0][n].id !== ZEIT_WORD;
      for (const b of B) {
        for (const c of C) {
          const made = this.#made[++at];
          if (!(a && b && c)) continue;
          const element = (made >>> 19) & 7;
          const lake = made >>> 22 === LAKE ? 1 : 0;
          const [floors, foes, treasure] = [(made >>> 16) & 7, (made >>> 8) & 0xff, made & 0xff];
          if (statue) all.statue[element][treasure + floors] = 1;
          all.boxes[element][treasure + lake] = 1;
          all.foes[element][foes + (this.volume.infection ? lake : 0)] = 1;
          for (let floor = 1; floor <= floors; floor++) {
            all.boxes[element][treasure + floor] = all.breakables[element][treasure + floor] = 1;
            all.foes[element][foes + floor] = 1;
          }
        }
      }
    });
    return (this.#reached = all);
  }

  /** The foes that will do: those asked for, and those one of the items can be drained from. */
  foes({ items, foes }: Query): Set<number> {
    const all = Object.entries(this.volume.tables.foes);
    return new Set(all.flatMap(([id, foe]) => (foes?.has(Number(id)) || foe.drains.some((d) => items.has(d)) ? [Number(id)] : [])));
  }

  /** How many of the draws in one place of an area miss. */
  #missesOf(area: Area, floor: number, query: Query): number {
    const { volume } = this;
    const { from, items } = query;
    if (from === "foes") {
      if (!volume.open(area, floor)) return MISS;
      const wanted = this.foes(query);
      return missing(volume.foes(area, floor).filter((id) => wanted.has(id)).length, 3);
    }
    if (from === "food") {
      const { field, dungeon } = volume.foods(area);
      return items.has((floor ? dungeon : field) ?? -1) ? 0 : MISS;
    }
    if (!volume.gives(area, from, floor)) return MISS;
    const hit = (list: number[]) => (5 * list.filter((i) => items.has(i)).length) / list.length;
    if (from !== "statue") return missing(hit(volume.draws(area, from, floor)), 5);
    const { first, extras } = volume.treasure(area);
    return misses(hit(first), hit(extras));
  }

  /**
   * How many draws miss, by element, or kind of field for food, and place; whether an area that begins at a
   * place has any that hit; and the strongest foe by element and place.
   */
  #asked(server: number, query: Query): { miss: Uint16Array[]; some: Uint8Array[]; levels: Uint8Array[] } {
    const { volume } = this;
    const { tables } = volume;
    const { from, items } = query;
    const lists = tables.foeLists[server].slice(0, tables.elements.length);
    const each = (of: (place: number) => number) => Uint16Array.from({ length: PLACES }, (_, place) => of(place));
    const levels = lists.map((list) =>
      Uint8Array.from({ length: PLACES }, (_, place) => volume.levelAt(list, place)),
    );
    // How many of the five draws from a place on hit.
    const hits = (list: number[], place: number) => {
      let n = 0;
      for (let i = 0; i < 5; i++) if (items.has(list[Math.min(place + i, LAST_PLACE)])) n++;
      return n;
    };
    let miss: Uint16Array[];
    if (from === "foes") {
      const wanted = this.foes(query);
      miss = lists.map((list) => each((place) => missing(volume.three(list, place).filter((id) => wanted.has(id)).length, 3)));
    } else if (from === "food") {
      const { field, dungeon, lake } = tables.foods;
      miss = dungeon.map((below, type) => Uint16Array.from([field[type] ?? lake, below], (code) => (items.has(code) ? 0 : MISS)));
    } else if (from === "statue") {
      const { first, extras } = tables.statue;
      miss = first[server].map((list) => each((place) => misses(hits(list, place), hits(extras[server], place))));
    } else {
      miss = tables[from][server].map((list) => each((place) => missing(hits(list, place), 5)));
    }
    // No area has more floors than eight.
    const some = miss.map((of) => Uint8Array.from(of, (_, place) => (of.slice(place, place + 9).some((n) => n < MISS) ? 1 : 0)));
    return { miss, some, levels };
  }

  /**
   * The story areas of a server by their places among all addresses. They are not what their words make
   * elsewhere, so they are asked for one by one. A text that two words have makes two addresses of one.
   */
  #stories(server: number): Map<number, Area> {
    const areas = new Map<number, Area>();
    const [, B, C] = this.slots;
    for (const s of this.volume.tables.stories) {
      if (s.server !== server) continue;
      const [as, bs, cs] = s.words.map((id, slot) => {
        const text = this.volume.words.get(id)?.text;
        return this.slots[slot].flatMap((w, n) => (w.text === text ? [n] : []));
      });
      for (const a of as) {
        for (const b of bs) {
          for (const c of cs) {
            const area = this.volume.area(server, [this.slots[0][a].id, B[b].id, C[c].id]);
            if (area) areas.set((a * B.length + b) * C.length + c, area);
          }
        }
      }
    }
    return areas;
  }
}

/** What several searches find. Their volumes must have the same words, in the same order. */
function together(searches: [Atlas, Query][]): Finds {
  const most = Math.max(...searches.map(([atlas]) => atlas.size));
  const into = new Float64Array(most);
  const each = searches.flatMap(([atlas, query]) =>
    query.servers.map((server) => into.slice(0, atlas.collect(server, query, into))),
  );
  const all = new Float64Array(each.reduce((n, some) => n + some.length, 0));
  each.reduce((n, some) => (all.set(some, n), n + some.length), 0);
  return new Finds(searches[0][0].slots, all.sort());
}

const opens = (volume: Volume, server: number): boolean => volume.tables.servers.some((s) => s.id === server);
const gives = (volume: Volume, id: number): boolean => (volume.words.get(id)?.held ?? null) !== null;

/** The first of the games, in their order, that has the server and gives the words; -1 for none. */
export const firstOf = (games: Volume[], server: number, words: Address): number =>
  games.findIndex((v) => opens(v, server) && words.every((id) => gives(v, id)));

/**
 * The addresses of all the games, in their order, each as it is in the first that has its server and gives its
 * words. What one gives the next has too, with its save.
 */
export function inAnyGame(atlases: Atlas[], query: Query): Finds {
  return together(
    atlases.flatMap((atlas, game): [Atlas, Query][] => {
      const { volume } = atlas;
      const ids = volume.tables.words.map((w) => w.id);
      const without = new Set([...(query.without ?? []), ...ids.filter((id) => !gives(volume, id))]);
      const before = atlases[game - 1]?.volume;
      const servers = query.servers.filter((s) => opens(volume, s));
      const known = servers.filter((s) => before && opens(before, s));
      const needs = new Set(ids.filter((id) => gives(volume, id) && before && !gives(before, id)));
      return [
        [atlas, { ...query, game, without, servers: servers.filter((s) => !known.includes(s)) }],
        [atlas, { ...query, game, without, servers: known, needs }],
      ];
    }),
  );
}

/** What the search needs of an address, in one number. */
const pack = (treasure: number, foes: number, floors: number, element: number, type: number): number =>
  ((type << 22) | (element << 19) | (floors << 16) | (foes << 8) | treasure) >>> 0;
