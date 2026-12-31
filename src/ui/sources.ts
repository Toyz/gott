import type { Atlas, Item, Source, Tables } from "../solver";

/** Where an item can be from, in the order one would rather have it. */
export const SOURCES: Source[] = ["statue", "trapped", "boxes", "breakables", "food", "foes"];

/** What is looked for, in one number: an item by its code, a foe as less than 0. */
export const foeLine = (id: number): number => -1 - id;

/** The same as the address bar has it. */
export const spelt = (line: number): string => (line < 0 ? `f${-1 - line}` : String(line));
export function heard(text: string): number | null {
  const [, foe, number] = /^(f?)(\d+)$/.exec(text) ?? [];
  return number === undefined ? null : foe ? foeLine(Number(number)) : Number(number);
}

const known = new WeakMap<Atlas, Map<number, Map<Source, Set<number>>>>();

/** What there is on each of a volume's servers, by where it is from: items, and the foes themselves with what is drained from them. */
export function sourcesOf(atlas: Atlas): Map<number, Map<Source, Set<number>>> {
  const { servers, foes } = atlas.volume.tables;
  const offered = (server: number, from: Source): Set<number> => {
    const all = atlas.offers(server, from);
    return from === "foes" ? new Set([...all].flatMap((id) => [foeLine(id), ...foes[id].drains])) : all;
  };
  let all = known.get(atlas);
  if (!all) known.set(atlas, (all = new Map(servers.map(({ id }) => [id, new Map(SOURCES.map((from) => [from, offered(id, from)]))]))));
  return all;
}

/** What kind of thing an item is. The game calls more than one kind a key item. */
export function kind({ foods }: Tables, code: number, item: Item): string {
  if (item.kind !== "Key items") return item.kind;
  if (item.name.startsWith("Virus Core")) return "Virus cores";
  return [foods.field, foods.dungeon, foods.lake, foods.egg].flat().includes(code) ? "Grunty food" : item.kind;
}

/** Of 100 Data Drains without an infection, how many give a foe's common, its uncommon and its rare item. */
export const DRAINS = [50, 46, 4];
