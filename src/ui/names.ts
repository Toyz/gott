import { type Tables, plain } from "../solver";
import { foeLine } from "./sources";

const dashed = (name: string): string => plain(name).replaceAll(" ", "-");

/** Items and foes by the names the address bar has for them. */
export class Names {
  #names = new Map<number, string>();
  #lines = new Map<string, number>();

  /** From the games in their order. A thing goes by its name in the last that has it. */
  constructor(games: Tables[]) {
    const things = new Map<number, { name: string; level?: number }>();
    for (const { items, foes } of games) {
      for (const [code, item] of Object.entries(items)) things.set(Number(code), item);
      for (const [id, foe] of Object.entries(foes)) things.set(foeLine(Number(id)), foe);
    }
    const times = new Map<string, number>();
    for (const { name } of things.values()) times.set(dashed(name), (times.get(dashed(name)) ?? 0) + 1);
    for (const [line, { name, level }] of things) {
      // Some of the data bugs share a name, and one foe has that of a blade: those have their level with it.
      const own = level === undefined || times.get(dashed(name)) === 1 ? dashed(name) : `${dashed(name)}-${level}`;
      this.#names.set(line, own);
      this.#lines.set(own, line);
    }
  }

  spelt(line: number): string {
    return this.#names.get(line) ?? "";
  }

  /** What a name stands for, or a number from before there were names: an item's code, and a foe's after an f. */
  heard(text: string): number | null {
    const [, foe, number] = /^(f?)(\d+)$/.exec(text) ?? [];
    if (number !== undefined) return foe ? foeLine(Number(number)) : Number(number);
    return this.#lines.get(dashed(text)) ?? null;
  }
}
