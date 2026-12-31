import { expect, it } from "vitest";
import { SHOWN, bare, facts, has, listAt, placeOf, sum } from "../../src/ui/effects";
import { SOURCES, sourcesOf } from "../../src/ui/sources";
import {
  type Address, type Area, Atlas, DOWN, EAST, type Floor, type Found, NORTH, type Query, SOUTH, type Shape, type Source, type Spot, UP, type Volume, WEST, way,
} from "../../src/solver";
import { load, read } from "../tables";

/** `check/VOLUME.json`: what piney apples' own area maker, held against the game's code, makes of an address. */
type Row = [
  server: number,
  words: Address,
  story: number,
  attributes: number[],
  element: number,
  floors: number,
  foeLevel: number,
  first: number[],
  extras: number[],
  given: number,
  foes: number[][],
  dungeon: number,
  lake: number,
];

/** Many numbers in one, as the engine's side has made it of the same: FNV-1a over their bytes. */
function digest(all: Iterable<number>): number {
  let h = 0x811c9dc5;
  for (const n of all) for (let i = 0; i < 4; i++) h = Math.imul(h ^ ((n >> (8 * i)) & 255), 0x01000193) >>> 0;
  return h;
}
/** Floors as the engine's side has them: each room with the number of its shape, and where its things are in tenths of a square. */
function flat({ dungeons: { shapes } }: Volume, floors: Floor[]): number[] {
  const at = (spots: Spot[]) => [2 * spots.length, ...spots.flat().map((n) => Math.round(10 * n))];
  const room = (r: Floor[number]) => [r.x, r.y, r.cells, r.exits, shapes.indexOf(r.shape), ...at(r.boxes), ...at(r.portals), ...at(r.statue ? [r.statue] : [])];
  return floors.flatMap((floor) => [...floor.flatMap(room), -1]);
}
const places = (area: Area) => Array.from({ length: area.floors + 1 }, (_, floor) => floor);

/** What a search has to say of an area, worked out for it alone and the long way round. */
function expected(volume: Volume, area: Area, { from, items, foes, maxFloor = Infinity, maxFoeLevel = Infinity }: Query) {
  const share = (list: number[]) => list.filter((i) => items.has(i)).length / list.length;
  const chance = (floor: number): number => {
    if (from === "food") return Number(items.has(volume.foods(area)[floor ? "dungeon" : "field"] ?? -1));
    if (from === "foes") {
      if (!volume.open(area, floor)) return 0;
      return volume.foes(area, floor).filter((id) => foes?.has(id) || share(volume.tables.foes[id].drains)).length / 3;
    }
    if (!volume.gives(area, from, floor)) return 0;
    if (from !== "statue") return share(volume.draws(area, from, floor));
    const { first, extras } = volume.treasure(area);
    return 1 - (1 - share(first)) * (1 - share(extras)) ** 2;
  };
  let best = { chance: 0, floor: 0, foeLevel: 0 };
  for (const floor of places(area)) {
    const foeLevel = volume.strongest(area, floor);
    if (floor > maxFloor || foeLevel > maxFoeLevel) continue;
    if (chance(floor) > best.chance + 1e-12) best = { chance: chance(floor), floor, foeLevel };
  }
  return best;
}

/** Holds the solver against the engine's answers for one of the games. Each has a file of its own, which run side by side. */
export function hold(name: string): void {
  const volume = load(name);
  const rows = read<Row[]>(`check/${name}.json`);
  const areas = rows.map(([server, words]) => volume.area(server, words)!);

  it("makes every area as the engine does", () => {
    expect(rows.length).toBeGreaterThan(2000);
    for (const [n, [server, words, story, attributes, element, floors, foeLevel, first, extras]] of rows.entries()) {
      const area = areas[n];
      const got = [
        area.story?.area ?? 0,
        [
          area.fieldType,
          area.dungeonSize,
          area.weather,
          area.ground,
          area.objects,
          area.areaLevel,
          area.enemyOffset,
          area.treasureOffset,
          area.portalOffset,
        ],
        area.element,
        area.floors,
        area.foeLevel,
      ];
      expect(got, `${server} ${words}`).toEqual([story, attributes, element, floors, foeLevel]);
      const treasure = volume.treasure(area);
      const set = area.story?.statues.some((s) => s.item !== null);
      if (!set) expect(treasure.first, `${server} ${words}`).toEqual(first);
      expect(treasure.extras, `${server} ${words}`).toEqual(extras);
    }
  });

  it("draws every list from where the engine draws it, in the field and on every floor", () => {
    const lists = ["boxes", "trapped", "sprung", "breakables", "statue", "extras"] as const;
    for (const [n, area] of areas.entries()) {
      const codes = (list: (typeof lists)[number], floor: number) => [...new Set(volume.draws(area, list, floor))].sort((a, b) => a - b);
      const all = lists.flatMap((list) => places(area).flatMap((floor) => [...codes(list, floor), -1]));
      expect(digest(all), `${area.server} ${area.words}`).toBe(rows[n][9]);
    }
  });

  it("has the engine's foes, in the field and on every floor", () => {
    for (const [n, area] of areas.entries()) {
      expect(places(area).map((floor) => volume.foes(area, floor)), `${area.server} ${area.words}`).toEqual(rows[n][10]);
    }
  });

  it("lays out every dungeon and every lake as the engine does", () => {
    for (const [n, area] of areas.entries()) {
      const at = `${area.server} ${area.words}`;
      const lake = volume.lake(area);
      // The story's are drawn by hand, and in the tables.
      expect(digest(area.story ? [] : flat(volume, volume.dungeon(area))), at).toBe(rows[n][11]);
      expect(digest(lake ? flat(volume, [lake]) : []), at).toBe(rows[n][12]);
    }
  });

  it("has ground under all that stands in a room, and up to every door", () => {
    // The rooms of the story's great fights are on no map of the game's, and are told as plain squares.
    const under = ([loops]: Shape, x: number, y: number) => {
      const crossed = ([left, top, ...runs]: number[]) => {
        let [at, down, over] = [left, top, 0];
        runs.forEach((n, i) => {
          if (i % 2 === 0) at += n;
          else {
            if (at > x && Math.min(down, down + n) < y && y < Math.max(down, down + n)) over++;
            down += n;
          }
        });
        // The last side goes back to the first corner.
        return over + Number(at > x && Math.min(down, top) < y && y < Math.max(down, top));
      };
      return loops.reduce((n, loop) => n + crossed(loop), 0) % 2 === 1;
    };
    const plain = ([loops]: Shape) => loops.length === 1 && loops[0].length === 5;
    let doors = 0;
    for (const area of areas) {
      const lake = volume.lake(area) ?? [];
      for (const floor of [...volume.dungeon(area), lake]) {
        for (const room of floor) {
          const at = `${area.server} ${area.words} room ${floor.indexOf(room)}`;
          const side = room.cells * 2.5;
          const near = ([x, y]: Spot, far = 1.4) => [-far, -0.6, 0.1, 0.6, far].some((i) => [-far, -0.6, 0.1, 0.6, far].some((j) => under(room.shape, x + i, y + j)));
          for (const spot of [...room.boxes, ...room.portals]) expect(near(spot), `${at} ${spot}`).toBe(true);
          // The spring of a lake is in the water, before the ground.
          if (room.statue) expect(near(room.statue, floor === lake ? 2.4 : 1.4), `${at} ${room.statue}`).toBe(true);
          const inside: [number, Spot][] = [
            [NORTH, [side / 2, 1.5]], [SOUTH, [side / 2, side - 1.5]], [WEST, [side - 1.5, side / 2]], [EAST, [1.5, side / 2]],
          ];
          for (const [way, spot] of inside) {
            if (!(room.exits & way)) continue;
            expect(near(spot), `${at} way ${way}`).toBe(true);
            doors++;
          }
          // A lake is come to by the gate, and a great fight has no stairs.
          const stairs = (room.exits & (floor === lake ? DOWN : UP | DOWN)) > 0 && !plain(room.shape);
          expect(room.shape.length === 2, `${at} stairs`).toBe(stairs);
        }
      }
    }
    expect(doors).toBeGreaterThan(10_000);
  });

  it("finds a way through every floor", () => {
    for (const area of areas) {
      for (const floor of volume.dungeon(area)) {
        const path = way(floor);
        const end = floor.findIndex((r) => r.exits & DOWN);
        const goal = end < 0 ? floor.findIndex((r) => r.statue) : end;
        // The last floor of some of the story's has no statue to go to.
        if (goal < 0) expect([area.story === null, path.length], `${area.server} ${area.words}`).toEqual([false, 0]);
        else expect(path.at(-1), `${area.server} ${area.words}`).toBe(goal);
      }
    }
  });

  it("shows sums that come to the place, for all there is and wherever it is", () => {
    for (const area of areas) {
      for (const shown of SHOWN) {
        for (const floor of places(area)) {
          if (shown === "statue" ? floor !== area.floors : !has(volume, area, shown, floor)) continue;
          const all = sum(volume, area, shown, floor).reduce((n, t) => (t.sign === "−" ? n - t.number : n + t.number), 0);
          const place = shown === "foes" ? volume.foePlace(area, floor) : volume.place(area, floor);
          expect(all, `${area.server} ${area.words} ${shown} ${floor}`).toBe(place);
        }
      }
    }
  });

  it("says the level the gate shows, and does not take the tier for one", () => {
    for (const [n, [server, words, story, , element, , foeLevel]] of rows.entries()) {
      const area = areas[n];
      const shown = `Level ${foeLevel}, ${volume.tables.elements[element]}, as the Chaos Gate shows it.`;
      expect(facts(volume, area).gate, `${server} ${words}`).toBe(story ? `${shown} An area of the story.` : shown);
      expect(sum(volume, area).some((t) => t.why.includes("level")), `${server} ${words}`).toBe(false);
    }
  });

  it("has an answer in the statue's place where there is none, and only there", () => {
    const zeit: Address = [131, ...rows[0][1].slice(1)] as Address;
    const all = [
      ...areas,
      ...volume.tables.stories.map((s) => volume.area(s.server, s.words)!),
      ...volume.tables.servers.map((s) => volume.area(s.id, zeit)!),
    ];
    for (const area of all) {
      const none = bare(volume, area);
      const at = `${area.server} ${area.words}`;
      expect(none === null, at).toBe(area.statue === "gott");
      if (!none) continue;
      expect(none.says, at).toBe(area.statue === "zeit" ? "A Zeit statue" : "No statue");
      const floors = area.story ? (area.story.floors ?? 0) : 4;
      expect([none.term.number, none.term.why.includes("no place")], at).toEqual([floors, floors === 0]);
      expect(none.term.from, at).toBe(area.story ? (area.story.ownMap ? "a map of its own" : "set by the story") : "Chronicling");
    }
  });

  it("has an answer for all else there is none of, and goes to the nearest place that has it", () => {
    for (const area of areas) {
      for (const shown of SHOWN) {
        const having = places(area).filter((floor) => has(volume, area, shown, floor));
        if (shown !== "statue") expect(bare(volume, area, shown) === null, `${area.server} ${area.words} ${shown}`).toBe(having.length > 0);
        for (const asked of [0, area.floors, 99]) {
          const near = placeOf(volume, area, shown, asked);
          if (!having.length) expect(near).toBeNull();
          else expect(Math.abs(near! - asked)).toBe(Math.min(...having.map((floor) => Math.abs(floor - asked))));
        }
        // A place one goes to is the one that is told of, whatever was listed before.
        for (const floor of places(area)) {
          const next = listAt(volume, area, shown, floor);
          if (next) expect(placeOf(volume, area, next, floor), `${area.server} ${area.words} ${shown} ${floor}`).toBe(floor);
          else expect([floor, volume.open(area, 0)], `${area.server} ${area.words}`).toEqual([0, false]);
          if (having.includes(floor)) expect(next).toBe(shown);
        }
      }
    }
  });

  it("finds what the area maker makes, and nothing else, whatever it is to be from", () => {
    const atlas = new Atlas(volume);
    const { servers, statue, foods, foes } = volume.tables;
    for (const { id: server } of servers) {
      const own = [
        ...areas.filter((a) => a.server === server),
        ...volume.tables.stories.filter((s) => s.server === server).map((s) => volume.area(server, s.words)!),
      ];
      const met = volume.tables.foeLists[server][2][60];
      const queries: [Source, Partial<Query>][] = [
        ["statue", { items: new Set([statue.first[server][3][97]]) }],
        ["statue", { items: new Set([statue.first[server][3][60]]), maxFloor: 2, maxFoeLevel: 80 }],
        ["trapped", { items: new Set([volume.tables.trapped[server][1][70]]) }],
        ["boxes", { items: new Set([volume.tables.boxes[server][2][40]]), maxFloor: 0 }],
        ["breakables", { items: new Set([volume.tables.breakables[server][0][129]]), maxFoeLevel: 30 }],
        ["food", { items: new Set([foods.lake]) }],
        ["food", { items: new Set([foods.dungeon[3]]) }],
        ["foes", { items: new Set([foes[met].drains[2]]) }],
        ["foes", { items: new Set(), foes: new Set([met]), maxFloor: 1 }],
      ];
      for (const [from, asked] of queries) {
        const query = { from, servers: [server], items: new Set<number>(), ...asked };
        const found = atlas.find(query);
        const about = `${from} ${[...query.items]} on ${server}`;
        if (query.maxFoeLevel === undefined) expect(found.length, about).toBeGreaterThan(0);
        const key = (words: Address) => (words[0] * 1000 + words[1]) * 1000 + words[2];
        const known = new Map<number, Found>();
        for (const f of found) known.set(key(f.words), f);
        expect(known.size, about).toBe(found.length);
        // Some of all it found, and all there is an answer for.
        const some = Array.from({ length: Math.min(found.length, 400) }, (_, i) => found.at(Math.floor((i * found.length) / 400)));
        for (const area of [...own, ...some.map((f) => volume.area(server, f.words)!)]) {
          const f = known.get(key(area.words));
          const { chance, floor, foeLevel } = expected(volume, area, query);
          const at = `${about}: ${area.words}`;
          expect(!!f, at).toBe(chance > 0);
          if (!f) continue;
          expect([f.server, f.floor, f.foeLevel], at).toEqual([server, floor, foeLevel]);
          expect(f.chance, at).toBeCloseTo(chance, 12);
        }
      }
    }
  });

  it("offers from each source what a search there finds, and nothing else", () => {
    const atlas = new Atlas(volume);
    const { tables } = volume;
    const without = new Set(tables.words.filter((w) => w.held === null).map((w) => w.id));
    for (const [server, sources] of sourcesOf(atlas)) {
      const count = (from: Source, line: number) => {
        const [items, foes] = line < 0 ? [[], [-1 - line]] : [[line], []];
        return atlas.find({ from, servers: [server], items: new Set(items), foes: new Set(foes), without }).length;
      };
      const lists: Partial<Record<Source, number[][]>> = {
        statue: [...tables.statue.first[server], tables.statue.extras[server]],
        trapped: tables.trapped[server],
        boxes: tables.boxes[server],
        breakables: tables.breakables[server],
        foes: tables.foeLists[server].slice(0, tables.elements.length).map((list) => list.map((id) => -1 - id)),
      };
      for (const from of SOURCES) {
        const offered = sources.get(from)!;
        const listed = new Set(lists[from]?.flat() ?? offered);
        // Out of reach is only what stands at an end of a list and nowhere else.
        const middle = new Set(lists[from]?.flatMap((list) => list.slice(3, 126)) ?? []);
        for (const line of listed) {
          if (offered.has(line) && middle.has(line)) continue;
          expect(count(from, line) > 0, `${from} ${line} on ${server}`).toBe(offered.has(line));
        }
      }
    }
  });

  it("tells of the foes there are, where the gate's level is not theirs", () => {
    let other = 0;
    for (const area of areas) {
      const [, least, level] = /(?:portals, f|\. F)oes of levels? (?:(\d+) to )?(\d+)\.$/.exec(facts(volume, area).field) ?? [];
      if (level === undefined) continue;
      const levels = volume.foes(area, 0).map((id) => volume.tables.foes[id].level);
      expect([Number(least ?? level), Number(level)], `${area.server} ${area.words}`).toEqual([Math.min(...levels), Math.max(...levels)]);
      if (Number(level) !== area.foeLevel) other++;
      // Infection's lakes alone have stronger ones than it says.
      expect(Number(level) === area.foeLevel || (name === "infection" && area.fieldType === 4)).toBe(true);
    }
    expect(other > 0).toBe(name === "infection");
  });
}
