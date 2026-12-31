import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type Address, Atlas, type Found, type Source, type Tables, Volume, firstOf, inAnyGame } from "../src/solver";
import { when } from "../src/ui/effects";
import { VOLUMES } from "../src/volumes";

const games = VOLUMES.map(
  ({ id }) => new Volume(JSON.parse(readFileSync(new URL(`../data/${id}.json`, import.meta.url), "utf8")) as Tables),
);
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
