import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type Address, type Tables, Volume, type Word, answers, hear, plain, wordsWith } from "../src/solver";
import { facts, rooms, statue } from "../src/ui/effects";

const load = (v: string) => new Volume(JSON.parse(readFileSync(new URL(`../data/${v}.json`, import.meta.url), "utf8")) as Tables);
const quarantine = load("quarantine");
const address = (...three: string[]) =>
  three.map((text, i) => quarantine.tables.words.find((w) => w.slot === "ABC"[i] && w.text === text)!.id) as Address;

describe("searching", () => {
  it("takes a text as it is typed", () => {
    expect(plain("  Hot-blooded ")).toBe("hot blooded");
    expect(plain("Traveler’s")).toBe(plain("traveler's"));
    expect(plain("Λ Aqua  Field")).toBe("λ aqua field");
  });

  it("ranks a beginning before a word within, and that before the rest", () => {
    expect(["Aqua Field", "White Aqua", "Laqua", "Field"].map((t) => answers(t, "aqua"))).toEqual([0, 1, 2, -1]);
    const found = wordsWith(quarantine.tables.words, "land").map((w) => w.text);
    expect(found).toContain("Haunted Land");
    expect(found.every((t) => t.toLowerCase().includes("land"))).toBe(true);
  });

  const slots = ["A", "B", "C"].map((slot) => quarantine.tables.words.filter((w) => w.slot === slot));
  const meant = (typed: string) => hear(quarantine, slots, plain(typed)).meant.map((w?: Word) => w?.text);

  it("hears every address that is typed out", () => {
    const [A, B, C] = slots;
    for (let n = 0; n < 103; n++) {
      const three = [A[n % A.length], B[(n * 7) % B.length], C[(n * 31) % C.length]].map((w) => w.text);
      expect(meant(three.join(" "))).toEqual(three);
    }
  });

  it("hears one as far as it is typed", () => {
    expect(meant("graceful haun")).toEqual(["Graceful", "Haunted", undefined]);
    expect(meant("bursting passed over aq")).toEqual(["Bursting", "Passed Over", "Aqua Field"]);
    expect(meant("passed over aqua field")).toEqual([undefined, "Passed Over", "Aqua Field"]);
    expect(meant("graceful aqua f")).toEqual(["Graceful", undefined, "Aqua Field"]);
    expect(meant("aqua field graceful")).toEqual([]);
  });

  it("means one word by a part of it, and shows the others with it", () => {
    const { slots: found, meant: one } = hear(quarantine, slots, "haunted");
    expect(one.map((w) => w?.text)).toEqual([undefined, "Haunted", undefined]);
    expect(found[2].map((w) => w.text)).toEqual(["Haunted Land"]);
  });

  it("hears the server in front of one", () => {
    for (const front of ["Λ", "lambda", "Lambda"]) {
      const { server, meant: three } = hear(quarantine, slots, plain(`${front} graceful haunted aqua field`));
      expect([server, ...three.map((w) => w?.text)]).toEqual([2, "Graceful", "Haunted", "Aqua Field"]);
    }
  });
});

describe("what an area is like", () => {
  it("has the rooms the dungeon's size gives", () => {
    const { words } = quarantine.tables;
    const sizes = new Set<string>();
    for (const c of words.filter((w) => w.slot === "C")) {
      const area = quarantine.area(4, [words[0].id, words.find((w) => w.slot === "B")!.id, c.id])!;
      if (area.story) continue;
      const [least, most] = rooms(quarantine, area)!;
      expect(quarantine.tables.dungeonSizes[area.dungeonSize]).toEqual([area.floors, least]);
      expect(most).toBe(least === 11 ? 14 : least + 4);
      sizes.add(`${area.floors}/${least}`);
    }
    expect(sizes.size).toBeGreaterThan(3);
  });

  it("says only what is sure of an area of the story", () => {
    for (const s of quarantine.tables.stories) {
      const area = quarantine.area(s.server, s.words)!;
      const { field, dungeon } = facts(quarantine, area);
      expect(field).toMatch(/^Set by the story/);
      expect(dungeon !== null).toBe(s.floors !== null);
    }
  });

  it("has no undefined in it", () => {
    const { words } = quarantine.tables;
    const slot = (s: string) => words.filter((w) => w.slot === s);
    for (const a of slot("A")) {
      for (const c of slot("C")) {
        const area = quarantine.area(1, [a.id, slot("B")[a.id % 100].id, c.id])!;
        const { field, dungeon } = facts(quarantine, area);
        expect([field, dungeon, statue(area)].join()).not.toMatch(/undefined|NaN/);
      }
    }
  });

  it("puts the statue on the last floor", () => {
    const area = quarantine.area(4, address("Graceful", "Haunted", "Aqua Field"))!;
    expect(statue(area)).toBe(`On floor ${area.floors}`);
  });
});
