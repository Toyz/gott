import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { SHOWN, bare, facts, has, placeOf, sum } from "../../src/ui/effects";
import { SOURCES, sourcesOf } from "../../src/ui/sources";
import {
  type Address, type Area, Atlas, DOWN, type Floor, type Found, type Query, type Source, type Tables, Volume, way,
} from "../../src/solver";

const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));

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

const load = (v: string) => new Volume(read<Tables>(`data/${v}.json`));

/** Many numbers in one, as the engine's side has made it of the same: FNV-1a over their bytes. */
function digest(all: Iterable<number>): number {
  let h = 0x811c9dc5;
  for (const n of all) for (let i = 0; i < 4; i++) h = Math.imul(h ^ ((n >> (8 * i)) & 255), 0x01000193) >>> 0;
  return h;
}
const flat = (floors: Floor[]) =>
  floors.flatMap((floor) => [...floor.flatMap((r) => [r.x, r.y, r.cells, r.exits, r.boxes, r.portals, Number(r.statue)]), -1]);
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
      expect(digest(area.story ? [] : flat(volume.dungeon(area))), at).toBe(rows[n][11]);
      expect(digest(lake ? flat([lake]) : []), at).toBe(rows[n][12]);
    }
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
      const [, level] = /(?:portals, f|\. F)oes up to level (\d+)\.$/.exec(facts(volume, area).field) ?? [];
      if (level === undefined) continue;
      expect(Number(level), `${area.server} ${area.words}`).toBe(Math.max(...volume.foes(area, 0).map((id) => volume.tables.foes[id].level)));
      if (Number(level) !== area.foeLevel) other++;
      // Infection's lakes alone have stronger ones than it says.
      expect(Number(level) === area.foeLevel || (name === "infection" && area.fieldType === 4)).toBe(true);
    }
    expect(other > 0).toBe(name === "infection");
  });
}
