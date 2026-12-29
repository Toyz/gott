import { type Area, LAST_PLACE, Volume, ZEIT_WORD, byPriority, heldWeather } from "./area";
import type { Address, Word } from "./types";

export interface Query {
  /** The servers any of which will do. */
  servers: readonly number[];
  /** The codes any of which will do. */
  items: ReadonlySet<number>;
  /** Words to do without: an address is made of the others alone. */
  without?: ReadonlySet<number>;
  /** Words an address must have one of. */
  needs?: ReadonlySet<number>;
  /** The most floors, and the strongest foe on the last. */
  maxFloors?: number;
  maxFoeLevel?: number;
  /** A number from 0 to 3 that all it finds is given. */
  game?: number;
}

export interface Found {
  game: number;
  server: number;
  words: Address;
  /** The chance of one of them at least among the three items, 0 to 1. */
  chance: number;
  floors: number;
  foeLevel: number;
}

/**
 * What a search found, the likeliest first, then the earliest game's, the shortest and the safest. There can
 * be millions, so each is one number, and an address only when it is asked for. From the top of the number
 * down: the chance that it is none of them in 125ths, game, floors, foes, server, and the address's place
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
      floors: (how >>> 11) & 0xf,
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
/** A chance is of so many: a draw of five, and two more. */
const MISS = 125;

/** One draw of the first item of which `n` in five hit, and two of the extras of which `m` do: how many of 125 miss. */
const misses = (n: number, m: number): number => (5 - n) * (5 - m) ** 2;

const packed = (miss: number, game: number, floors: number, foeLevel: number, server: number, at: number): number =>
  ((miss << 17) | (game << 15) | (floors << 11) | (foeLevel << 3) | server) * ADDRESSES + at;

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
  /** What was worked out by what it was worked out from: the four games have the same. */
  static readonly #worked = new Map<string, Uint32Array>();
  readonly slots: Word[][];
  readonly #made: Uint32Array;

  constructor(readonly volume: Volume) {
    const { words, springDungeon, dungeonSizes, elementOf } = volume.tables;
    this.slots = ["A", "B", "C"].map((slot) => words.filter((w) => w.slot === slot));
    const from = JSON.stringify([words.map((w) => [w.id, w.slot, w.priority, w.sets]), springDungeon, dungeonSizes, elementOf]);
    this.#made = Atlas.#worked.get(from) ?? this.#work();
    Atlas.#worked.set(from, this.#made);
  }

  get size(): number {
    return this.#made.length;
  }

  #work(): Uint32Array {
    const { springDungeon, dungeonSizes, elementOf } = this.volume.tables;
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

  /** The addresses that can give one of the items. */
  find(query: Query): Finds {
    return together([[this, query]]);
  }

  /** Those of one server, put into `into` in no order. Gives back how many. */
  collect(server: number, query: Query, into: Float64Array): number {
    const { tables } = this.volume;
    const { items, without, needs, maxFloors = Infinity, maxFoeLevel = Infinity, game = 0 } = query;
    const [A, B, C] = this.slots;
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
    const stories = this.#stories(server);
    const lacks = (...words: number[]) => needs !== undefined && !words.some((id) => needs.has(id));
    let n = 0;
    let at = -1;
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
        const short = lacks(a.id, b.id);
        for (const c of C) {
          const made = this.#made[++at];
          if (made === NOTHING || without?.has(c.id) || (short && lacks(c.id))) continue;
          const { place, foes, floors, element } = unpack(made);
          const miss = misses(first[element][place], extras[place]);
          if (miss === MISS || floors > maxFloors) continue;
          const foeLevel = foeLevels[element][Math.min(foes, foeLevels[element].length - 1)];
          if (foeLevel > maxFoeLevel || stories.has(at)) continue;
          into[n++] = packed(miss, game, floors, foeLevel, server, at);
        }
      }
    }
    for (const [at, area] of stories) {
      if (area.statue !== "gott" || area.words.some((id) => without?.has(id)) || lacks(...area.words)) continue;
      if (area.floors > maxFloors || area.foeLevelBelow > maxFoeLevel) continue;
      const { first, extras } = this.volume.treasure(area);
      const hit = (list: number[]) => (5 * list.filter((i) => items.has(i)).length) / list.length;
      const miss = misses(hit(first), hit(extras));
      if (miss < MISS) into[n++] = packed(miss, game, area.floors, area.foeLevelBelow, server, at);
    }
    return n;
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

const pack = (place: number, foes: number, floors: number, element: number): number =>
  ((((element << FLOOR_BITS) | floors) << (PLACE_BITS + FOES_BITS)) | (foes << PLACE_BITS) | place) >>> 0;

const unpack = (made: number) => ({
  place: made & 0xff,
  foes: (made >>> PLACE_BITS) & 0xff,
  floors: (made >>> (PLACE_BITS + FOES_BITS)) & 0xf,
  element: made >>> (PLACE_BITS + FOES_BITS + FLOOR_BITS),
});
