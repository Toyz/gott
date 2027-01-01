import { describe, expect, it } from "vitest";
import { type Address, Atlas, type Found, type Source, type Volume, firstOf, inAnyGame } from "../src/solver";
import { again, when } from "../src/ui/effects";
import { Names } from "../src/ui/names";
import { foeLine } from "../src/ui/sources";
import { VOLUMES } from "../src/volumes";
import { load } from "./tables";

const games = VOLUMES.map(({ id }) => load(id));
const atlases = games.map((v) => new Atlas(v));
const last = games[3];
const servers = last.tables.servers.map((s) => s.id);
const code = (name: string) => Number(Object.entries(last.tables.items).find(([, i]) => i.name === name)![0]);
const never = (v: Volume) => new Set(v.tables.words.filter((w) => w.held === null).map((w) => w.id));
const key = (f: Found) => [f.server, ...f.words].join();

describe("the four games", () => {
  it("have the same words in the same order, and lose none", () => {
    for (const [g, v] of games.entries()) {
      expect(v.tables.words.map((w) => [w.id, w.sets])).toEqual(last.tables.words.map((w) => [w.id, w.sets]));
      const lost = v.tables.words.filter((w) => w.held !== null && games[g + 1]?.words.get(w.id)?.held === null);
      expect(lost).toEqual([]);
    }
  });

  it("have a name in the address for every item and every foe, and know the numbers from before", () => {
    const names = new Names(games.map((v) => v.tables));
    const seen = new Map<string, number>();
    for (const { tables } of games) {
      const lines = [...Object.keys(tables.items).map(Number), ...Object.keys(tables.foes).map((id) => foeLine(Number(id)))];
      for (const line of lines) {
        const name = names.spelt(line);
        expect(name).toMatch(/^[\p{L}\p{N}]+(-[\p{L}\p{N}]+)*$/u);
        expect(name, String(line)).not.toMatch(/^f?\d+$/);
        expect(names.heard(name), name).toBe(line);
        expect(seen.get(name) ?? line, name).toBe(line);
        seen.set(name, line);
        expect(names.heard(line < 0 ? `f${-1 - line}` : String(line))).toBe(line);
      }
    }
    expect([names.spelt(code("Artisan's Soul")), names.heard("Artisan's Soul")]).toEqual(["artisans-soul", 655379]);
    expect(names.heard("no such thing")).toBeNull();
  });

  it("say so where a list has a thing more than once among the five", () => {
    const [a, b, c, d, e] = ["Health Drink", "Holy Sap", "Restorative", "Antidote", "Mage's Soul"].map(code);
    expect(again(last, [a, b, c, d, e])).toBeNull();
    expect(again(last, [a, b, c, d, a])).toBe("The game's own list repeats itself: 2 of these 5 are Health Drink.");
    expect(again(last, [a, b, a, b, c])).toBe("The game's own list repeats itself: 2 of these 5 are Health Drink and 2 are Holy Sap.");
  });

  it.each<[string, Source]>([
    ["Fire Helm", "statue"],
    ["Tiger King", "statue"],
    ["Steel Blades", "statue"],
    ["Spark Blades", "statue"],
    ["Bloody Lance", "statue"],
    ["Raccoon Earcap", "trapped"],
    ["Piney Apple", "food"],
  ])("have each area of the %s once, in its first game: %s", (name, from) => {
    const items = new Set([code(name)]);
    const any = [...inAnyGame(atlases, { from, servers, items })];
    const all = [...atlases[3].find({ from, servers, items, without: never(last) })];
    expect(any.length).toBeGreaterThan(0);
    expect(any.map(key).sort()).toEqual(all.map(key).sort());
    for (const f of any.filter((_, i) => i % 97 === 0 || i < 300)) {
      expect(f.game, key(f)).toBe(firstOf(games, f.server, f.words));
      // As it is in that game, whose foes are not always the last one's.
      const area = games[f.game].area(f.server, f.words)!;
      expect(f.foeLevel, key(f)).toBe(games[f.game].strongest(area, f.floor));
      if (from === "statue") expect(f.floor, key(f)).toBe(area.floors);
    }
    const order = (f: Found) => [-f.chance, f.game, f.floor, f.foeLevel, f.server];
    for (let i = 1; i < any.length; i++) {
      const [a, b] = [order(any[i - 1]), order(any[i])];
      const at = a.findIndex((n, k) => Math.abs(n - b[k]) > 1e-12);
      expect(at < 0 || a[at] < b[at], `${i}`).toBe(true);
    }
  });

  it("does without crossed out words in any of them", () => {
    const gone = new Set([last.tables.words[0].id]);
    const some = [...inAnyGame(atlases, { from: "statue", servers, items: new Set([code("Fire Helm")]), without: gone })];
    expect(some.length).toBeGreaterThan(0);
    expect(some.some((f) => f.words.some((id) => gone.has(id)))).toBe(false);
  });

  it("says when an area can be entered", () => {
    const words = (...three: string[]) =>
      three.map((text, i) => last.tables.words.find((w) => w.slot === "ABC"[i] && w.text === text)!.id) as Address;
    const at = words("Graceful", "Haunted", "Aqua Field");
    const first = firstOf(games, 0, at);
    expect(when(games, 0, at)).toMatch(new RegExp(`^${VOLUMES[first].name}`));
    // A server the earlier ones do not have yet.
    expect(when(games, 4, at)).toBe("Quarantine.");
    const starts = (slot: string) =>
      last.tables.words.find((w) => w.slot === slot && games.every((v) => v.words.get(w.id)!.held === "start"))?.id;
    const always = ["A", "B", "C"].map(starts);
    if (always.every((id) => id !== undefined)) expect(when(games, 0, always as Address)).toBe("Any of the four.");
  });
});
