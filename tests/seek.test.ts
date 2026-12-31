import { describe, expect, it } from "vitest";
import { type Address, type Word, answers, hear, plain, wordsWith } from "../src/solver";
import { SHOWN, against, facts, fieldPortals, statue, sum, told, when } from "../src/ui/effects";
import { load } from "./tables";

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
  it("has the floors the dungeon's size gives, and rooms enough on each", () => {
    const { words } = quarantine.tables;
    const sizes = new Set<string>();
    for (const c of words.filter((w) => w.slot === "C")) {
      const area = quarantine.area(4, [words[0].id, words.find((w) => w.slot === "B")!.id, c.id])!;
      if (area.story) continue;
      const dungeon = quarantine.dungeon(area);
      const [floors, least] = quarantine.tables.dungeonSizes[area.dungeonSize];
      expect([dungeon.length, area.floors]).toEqual([floors, floors]);
      const all = dungeon.reduce((n, floor) => n + floor.length, 0);
      expect(facts(quarantine, area).dungeon).toContain(`, ${all} rooms in all, `);
      for (const floor of dungeon) expect(told(floor)[0]).toBe(`${floor.length} rooms`);
      sizes.add(`${floors}/${least}`);
    }
    expect(sizes.size).toBeGreaterThan(3);
  });

  it("tells an area of the story as fully as any other", () => {
    const own: number[] = [];
    const bare: number[] = [];
    for (const s of quarantine.tables.stories) {
      const area = quarantine.area(s.server, s.words)!;
      const told = facts(quarantine, area);
      expect(Object.values(told).join(), `area ${s.area}`).not.toMatch(/undefined|NaN/);
      expect(told.gate).toMatch(/ An area of the story\.$/);
      expect(told.dungeon === "None.", `area ${s.area}`).toBe(s.floors === null);
      if (told.field === "A map of its own, with no portals.") own.push(area.story!.area);
      else expect(told.field).toContain(`which makes its element ${quarantine.tables.elements[area.element]}`);
      if (told.field.endsWith(" No portals.")) bare.push(area.story!.area);
      else if (area.fieldType !== 4 && !s.ownMap && s.area !== 14) expect(told.field).toContain(" 16 portals, ");
    }
    // Two rows have one address, and the game takes the first.
    expect(own.sort((a, b) => a - b)).toEqual([13, 15, 16, 43, 66, 66, 91]);
    // The twenty that begin with Detestable, which have no way down either.
    expect(bare.sort((a, b) => a - b)).toEqual([28, 39, 40, 41, 42, 53, 54, 55, 56, 57, 78, 79, 80, 81, 82, 109, 110, 111, 112, 113]);
  });

  it("knows the one server an area of the story is on", () => {
    const ground = address("Hidden", "Forbidden", "Holy Ground");
    expect(quarantine.home(ground)?.server).toBe(0);
    expect([0, 1, 2, 3, 4].map((s) => quarantine.area(s, ground)!.story?.area ?? 0)).toEqual([15, 0, 0, 0, 0]);
    expect(facts(quarantine, quarantine.area(0, ground)!)).toMatchObject({ field: "A map of its own, with no portals.", dungeon: "None." });
    expect(quarantine.home(address("Graceful", "Haunted", "Aqua Field"))).toBeNull();
    for (const s of quarantine.tables.stories) expect(quarantine.home(s.words)?.server).toBe(s.server);
  });

  it("says what a protected gate takes", () => {
    const told = (server: number, ...three: [string, string, string]) =>
      facts(quarantine, quarantine.area(server, address(...three))!);
    expect(told(0, "Bursting", "Passed Over", "Aqua Field").locks).toBeNull();
    const taking = quarantine.tables.stories.filter((s) => s.locks);
    expect(taking.length).toBe(28);
    for (const s of taking) {
      const { locks } = facts(quarantine, quarantine.area(s.server, s.words)!);
      for (const [core, n] of s.locks!) expect(locks).toContain(` ${n}\u00a0${core.at(-1)}`);
    }
    expect(told(1, "Chosen", "Hopeless", "Nothingness").locks).toBe(
      "Protected. The first time it takes these Virus Cores: 1\u00a0P, 1\u00a0A, 4\u00a0B, 1\u00a0C.",
    );
  });

  it("has no undefined in it", () => {
    const { words } = quarantine.tables;
    const slot = (s: string) => words.filter((w) => w.slot === s);
    for (const a of slot("A")) {
      for (const c of slot("C")) {
        const area = quarantine.area(1, [a.id, slot("B")[a.id % 100].id, c.id])!;
        const all = [...Object.values(facts(quarantine, area)), statue(quarantine, area), when([quarantine], 1, area.words)];
        for (const shown of SHOWN) all.push(...sum(quarantine, area, shown, area.floors).flatMap((t) => [t.why, t.from, `${t.number}`]));
        expect(all.join()).not.toMatch(/undefined|NaN/);
      }
    }
  });

  it("has the element's weapons beside those of the Twin Blade", () => {
    const { words, elements } = quarantine.tables;
    const slot = (s: string) => words.filter((w) => w.slot === s);
    const classes: Record<string, string> = {
      Earth: "Heavy Blade", Water: "Blademaster", Fire: "Heavy Blade", Wood: "Heavy Axe", Thunder: "Long Arm", Darkness: "Wavemaster",
    };
    const seen = new Set<string>();
    for (const c of slot("C")) {
      for (const server of [0, 1, 2]) {
        const area = quarantine.area(server, [slot("A")[1].id, slot("B")[c.id % 100].id, c.id])!;
        if (area.story) continue;
        const element = elements[area.element];
        expect(facts(quarantine, area).weapons, `${element} on ${server}`).toMatch(new RegExp(`^Twin Blade and ${classes[element]}(,| in the statue)`));
        seen.add(element);
      }
    }
    expect(seen.size).toBe(6);
  });

  it("knows where a spring is, and what it does by its sky", () => {
    const { words, springs } = quarantine.tables;
    expect(springs).toEqual([2, 3, 8, 9, 10]);
    for (const c of words.filter((w) => w.slot === "C")) {
      const area = quarantine.area(0, [words[0].id, words.find((w) => w.slot === "B")!.id, c.id])!;
      const { spring } = facts(quarantine, area);
      expect(spring !== null, `${area.words}`).toBe([4, ...springs].includes(area.fieldType) && !area.story?.ownMap);
      if (spring && area.weather >= 4) expect(spring).toContain("Throw in armour and answer Neither: it comes back two ranks higher. A weapon comes back one rank lower.");
      if (spring && area.weather === 0) expect(spring).toContain("Throw in a weapon and answer Neither: it comes back two ranks higher. Armour comes back one rank lower.");
    }
  });

  it("draws as many portals as it tells of", () => {
    for (const { server, words } of quarantine.tables.stories) {
      const area = quarantine.area(server, words)!;
      const [, says] = /(\d+) portals, /.exec(facts(quarantine, area).field) ?? [];
      expect(fieldPortals(area), `${words}`).toBe(Number(says ?? 0));
    }
  });

  it("names what a foe is weak to", () => {
    expect(against(quarantine, [1, 1, 1, 1, 1, 1])).toBe("weak to no element");
    const { elements } = quarantine.tables;
    expect(against(quarantine, [3, 1, 2, 2, 2, 5])).toBe(`weak to ${elements[1]}, strong against ${elements[5]}`);
  });

  it("puts the statue on the last floor", () => {
    const area = quarantine.area(4, address("Graceful", "Haunted", "Aqua Field"))!;
    expect(statue(quarantine, area)).toBe(`The Gott statue of Wood, on floor ${area.floors}`);
  });

  it("says from which level to which the foes are", () => {
    const { field, dungeon } = facts(quarantine, quarantine.area(0, address("Bursting", "Passed Over", "Aqua Field"))!);
    expect(dungeon).toBe("2 floors, 10 rooms in all, foes of levels 1 to 3.");
    expect(field).toContain("No portals but the story's.");
  });
});
