import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { draws } from "../src/ui/effects";
import { type Address, Atlas, type Found, type Tables, Volume, type Word } from "../src/solver";

const load = (v: string) => new Volume(JSON.parse(readFileSync(new URL(`../data/${v}.json`, import.meta.url), "utf8")) as Tables);

it("says of the five draws what they are", () => {
  for (let place = 0; place < 140; place++) {
    const last = Array.from({ length: 5 }, (_, i) => Math.min(place + i, 129)).filter((n) => n === 129).length;
    if (last === 5) expect(draws(place)).toContain("always the last");
    else if (last > 1) expect(draws(place)).toBe(`One of ${place} to 129, and ${last} in 5 the last`);
    else expect(draws(place)).toBe(`One of ${place} to ${place + 4}, each as likely`);
  }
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
    const found = atlas.find({ from: "statue", servers: [omega], items: new Set([code("Caduceus Rod")]) });
    expect([...found].find((f) => f.words.join() === address.join())?.chance).toBeCloseTo(0.2, 12);
  });

  it("does without the words one has not got", () => {
    const items = new Set([code("Caduceus Rod")]);
    const without = new Set([word("Haunted").id]);
    const found = atlas.find({ from: "statue", servers: [omega], items, without });
    expect(found.length).toBeGreaterThan(0);
    expect([...found].some((f) => f.words.includes(word("Haunted").id))).toBe(false);
  });

  it("keeps to the floors and the foes asked for", () => {
    const items = new Set([code("Caduceus Rod")]);
    const all = atlas.find({ from: "statue", servers: [omega], items });
    const few = atlas.find({ from: "statue", servers: [omega], items, maxFloor: 2, maxFoeLevel: 80 });
    expect(few.length).toBeLessThan(all.length);
    expect([...few].every((f) => f.floor <= 2 && f.foeLevel <= 80)).toBe(true);
  });

  it("looks on any server at once, the best of all of them first", () => {
    const items = new Set([code("Fire Helm")]);
    const servers = volume.tables.servers.map((s) => s.id);
    const all = [...atlas.find({ from: "statue", servers, items })];
    const key = (f: Found) => [f.server, ...f.words].join();
    const each = servers.flatMap((server) => [...atlas.find({ from: "statue", servers: [server], items })]);
    expect(new Set(all.map((f) => f.server)).size).toBeGreaterThan(1);
    expect(all.map(key).sort()).toEqual(each.map(key).sort());
    for (let i = 1; i < all.length; i++) {
      const [a, b] = [all[i - 1], all[i]];
      const order = b.chance - a.chance || a.floor - b.floor || a.foeLevel - b.foeLevel || a.server - b.server;
      expect(order).toBeLessThanOrEqual(1e-12);
    }
  });

  it("keeps those with a word of each set", () => {
    const all = atlas.find({ from: "statue", servers: [omega], items: new Set([code("Tiger King")]) });
    const [a, c] = [new Set([word("Graceful").id, word("Collapsed").id]), new Set([word("Aqua Field").id, word("Haunted").id])];
    const want = [...all].filter((f) => f.words.some((id) => a.has(id)) && f.words.some((id) => c.has(id)));
    expect(want.length).toBeGreaterThan(0);
    expect([...all.having([a, c])]).toEqual(want);
    expect(all.having([]).length).toBe(all.length);
  });
});
