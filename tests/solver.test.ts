import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bare, draws, facts, sum } from "../src/ui/effects";
import { type Address, Atlas, type Found, type Tables, Volume, type Word } from "../src/solver";

const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));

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
];

const volumes = ["infection", "mutation", "outbreak", "quarantine"];
const load = (v: string) => new Volume(read<Tables>(`data/${v}.json`));

describe.each(volumes)("%s", (name) => {
  const volume = load(name);
  const rows = read<Row[]>(`check/${name}.json`);

  it("makes every area as the engine does", () => {
    expect(rows.length).toBeGreaterThan(2000);
    for (const [server, words, story, attributes, element, floors, foeLevel, first, extras] of rows) {
      const area = volume.area(server, words)!;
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

  it("shows a sum that comes to the place", () => {
    for (const [server, words] of rows) {
      const area = volume.area(server, words)!;
      const all = sum(volume, area).reduce((n, t) => (t.sign === "−" ? n - t.number : n + t.number), 0);
      expect(all, `${server} ${words}`).toBe(area.place);
    }
  });

  it("says the level the gate shows, and does not take the tier for one", () => {
    for (const [server, words, story, , element, , foeLevel] of rows) {
      const area = volume.area(server, words)!;
      const shown = `Level ${foeLevel}, ${volume.tables.elements[element]}, as the Chaos Gate shows it.`;
      expect(facts(volume, area).gate, `${server} ${words}`).toBe(story ? `${shown} An area of the story.` : shown);
      expect(sum(volume, area).some((t) => t.why.includes("level")), `${server} ${words}`).toBe(false);
    }
  });

  it("has an answer in the statue's place where there is none, and only there", () => {
    const zeit: Address = [131, ...rows[0][1].slice(1)] as Address;
    const areas = [
      ...rows.map(([server, words]) => volume.area(server, words)!),
      ...volume.tables.stories.map((s) => volume.area(s.server, s.words)!),
      ...volume.tables.servers.map((s) => volume.area(s.id, zeit)!),
    ];
    for (const area of areas) {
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

  it("says of the five draws what they are", () => {
    for (const [server, words, , , , , , first] of rows) {
      const area = volume.area(server, words)!;
      const last = Array.from({ length: 5 }, (_, i) => Math.min(area.place + i, 129)).filter((n) => n === 129).length;
      const says = draws(area);
      if (last === 5) expect(says).toContain("always the last");
      else if (last > 1) expect(says).toBe(`One of ${area.place} to 129, and ${last} in 5 the last`);
      else expect(says).toBe(`One of ${area.place} to ${area.place + 4}, each as likely`);
      expect(first.length).toBe(5);
    }
  });

  it("finds what the area maker makes, and nothing else", () => {
    const atlas = new Atlas(volume);
    const { statue, servers } = volume.tables;
    for (const { id: server } of servers) {
      const item = statue.first[server][3][97];
      const found = atlas.find({ servers: [server], items: new Set([item]) });
      expect(found.length).toBeGreaterThan(0);
      const chance = new Map([...found].map((f) => [f.words.join(), f]));
      expect(chance.size).toBe(found.length);
      const some = rows.filter(([s]) => s === server).map(([, words]) => words);
      for (const words of [...some, ...[...found].slice(0, 500).map((f) => f.words)]) {
        const area = volume.area(server, words)!;
        const { first, extras } = volume.treasure(area);
        const hit = area.statue === "gott" && [...first, ...extras].includes(item);
        const f = chance.get(words.join());
        expect(!!f, `${server} ${words}`).toBe(hit);
        if (!f) continue;
        expect([f.server, f.floors, f.foeLevel], `${words}`).toEqual([server, area.floors, area.foeLevelBelow]);
        const share = (list: number[]) => list.filter((i) => i === item).length / list.length;
        expect(f.chance, `${words}`).toBeCloseTo(1 - (1 - share(first)) * (1 - share(extras)) ** 2, 12);
      }
    }
  });
});

describe("a search", () => {
  const volume = load("quarantine");
  const atlas = new Atlas(volume);
  const word = (text: string): Word => volume.tables.words.find((w) => w.text === text)!;
  const code = (name: string) =>
    Number(Object.entries(volume.tables.items).find(([, i]) => i.name === name)![0]);
  const omega = 4;
  const address: Address = [word("Graceful").id, word("Haunted").id, word("Aqua Field").id];

  it("knows Graceful Haunted Aqua Field", () => {
    const area = volume.area(omega, address)!;
    expect([area.areaLevel, area.treasureOffset, area.floors, area.place]).toEqual([4, -6, 5, 84]);
    expect(volume.tables.elements[area.element]).toBe("Wood");
    const names = volume.treasure(area).first.map((i) => volume.tables.items[i].name);
    expect(names).toEqual(["Magus Solleret", "Alien Leg Mail", "Tiger King", "Caduceus Rod", "Golden Crown"]);
    const found = atlas.find({ servers: [omega], items: new Set([code("Caduceus Rod")]) });
    expect([...found].find((f) => f.words.join() === address.join())?.chance).toBeCloseTo(0.2, 12);
  });

  it("does without the words one has not got", () => {
    const items = new Set([code("Caduceus Rod")]);
    const without = new Set([word("Haunted").id]);
    const found = atlas.find({ servers: [omega], items, without });
    expect(found.length).toBeGreaterThan(0);
    expect([...found].some((f) => f.words.includes(word("Haunted").id))).toBe(false);
  });

  it("keeps to the floors and the foes asked for", () => {
    const items = new Set([code("Caduceus Rod")]);
    const all = atlas.find({ servers: [omega], items });
    const few = atlas.find({ servers: [omega], items, maxFloors: 2, maxFoeLevel: 80 });
    expect(few.length).toBeLessThan(all.length);
    expect([...few].every((f) => f.floors <= 2 && f.foeLevel <= 80)).toBe(true);
  });

  it("looks on any server at once, the best of all of them first", () => {
    const items = new Set([code("Fire Helm")]);
    const servers = volume.tables.servers.map((s) => s.id);
    const all = [...atlas.find({ servers, items })];
    const key = (f: Found) => [f.server, ...f.words].join();
    const each = servers.flatMap((server) => [...atlas.find({ servers: [server], items })]);
    expect(new Set(all.map((f) => f.server)).size).toBeGreaterThan(1);
    expect(all.map(key).sort()).toEqual(each.map(key).sort());
    for (let i = 1; i < all.length; i++) {
      const [a, b] = [all[i - 1], all[i]];
      const order = b.chance - a.chance || a.floors - b.floors || a.foeLevel - b.foeLevel || a.server - b.server;
      expect(order).toBeLessThanOrEqual(1e-12);
    }
  });

  it("keeps those with a word of each set", () => {
    const all = atlas.find({ servers: [omega], items: new Set([code("Tiger King")]) });
    const [a, c] = [new Set([word("Graceful").id, word("Collapsed").id]), new Set([word("Aqua Field").id, word("Haunted").id])];
    const want = [...all].filter((f) => f.words.some((id) => a.has(id)) && f.words.some((id) => c.has(id)));
    expect(want.length).toBeGreaterThan(0);
    expect([...all.having([a, c])]).toEqual(want);
    expect(all.having([]).length).toBe(all.length);
  });
});
