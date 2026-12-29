import type { Address, Area, Attributes, Volume, Word } from "../solver";

export const FIELDS = [
  "Lava field",
  "Scorched battlefield",
  "Cactus land",
  "Desert",
  "Forest lake",
  "Snowfield",
  "Ice field",
  "Ruined fortress",
  "Red badlands",
  "Autumn wood",
  "Green meadow",
];

export const signed = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`);
export const floors = (n: number): string => (n === 1 ? "1 floor" : `${n} floors`);

/** One number of the sum that ends at the statue's place in the list. */
export interface Term {
  sum: string;
  why: string;
  /** The slot of the word it is from; -1 where it is the three together. */
  slot: number;
}

/** The word each attribute is taken from; none where the seed gives it. */
export function setBy(volume: Volume, address: Address, key: keyof Attributes): Word | null {
  const words = address.map((id) => volume.words.get(id)!).filter((w) => w.sets[key] !== undefined);
  // Of equals the later slot counts.
  return words.reduce<Word | null>((best, w) => (!best || w.priority >= best.priority ? w : best), null);
}

/** The sum of an area, each number with the word that brings it. */
export function terms(volume: Volume, area: Area): Term[] {
  const slot = (key: keyof Attributes) => area.words.indexOf(setBy(volume, area.words, key)?.id ?? -1);
  if (area.story) {
    const from = area.place - area.floors;
    return [
      { sum: String(from), why: "set by the story", slot: -1 },
      { sum: signed(area.floors), why: floors(area.floors), slot: -1 },
    ];
  }
  const together = (says: string, slot: number) => ({ why: slot < 0 ? `${says}, from the three together` : says, slot });
  return [
    { sum: String(25 * (area.areaLevel - 1) + 10), ...together(`area level ${area.areaLevel}`, slot("areaLevel")) },
    { sum: signed(area.treasureOffset), ...together("treasure", slot("treasureOffset")) },
    { sum: signed(area.floors), ...together(floors(area.floors), slot("dungeonSize")) },
  ];
}
