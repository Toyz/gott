import { type Address, type Area, type Attributes, LAST_PLACE, type Volume, type Word, firstOf } from "../solver";
import { called } from "../volumes";

export const FIELDS = [
  "Lava field",
  "Scorched battlefield",
  "Cactus land",
  "Desert",
  "A lake in the place of a field",
  "Snowfield",
  "Ice field",
  "Ruined fortress",
  "Red badlands",
  "Autumn wood",
  "Green meadow",
];

export const floors = (n: number): string => (n === 1 ? "1 floor" : `${n} floors`);

/** The skies by the number an area has for its weather: where it snows, and everywhere else. */
const SNOWY = ["light snow by day", "light snow in the evening", "light snow at night", "light snow by day", "heavy snow by day", "heavy snow at night"];
const SKIES = ["a clear day", "a clear evening", "a clear night", "a cloudy day", "rain by day", "rain at night", "a storm by day", "a storm at night"];
/** The kind of field that is none: the gate leads to a lake, and the dungeon is under it. */
const LAKE = 4;
/** What a story area has for its portals where its field has none. */
const NO_PORTALS = 3;
/** Bursting Passed Over Aqua Field, where one learns to play. */
const LESSON = 14;

/** The fewest and the most rooms on a floor; none where the story has laid the floors out. */
export function rooms(volume: Volume, area: Area): [least: number, most: number] | null {
  if (area.story) return null;
  const [, least] = volume.tables.dungeonSizes[area.dungeonSize];
  // Up to four more by chance, but what would be fifteen is twelve.
  return [least, Math.min(least + 4, 14)];
}

/** What an area is like: as the gate has it and what the gate takes, its field, and its dungeon. */
export function facts(volume: Volume, area: Area): { gate: string; locks: string | null; field: string; dungeon: string } {
  const { story, fieldType } = area;
  const element = volume.tables.elements[area.element];
  const cores = story?.locks?.map(([core, n]) => `${n}\u00a0${core.replace("Virus Core ", "")}`);
  return {
    gate: `Level ${area.foeLevel}, ${element}, as the Chaos Gate shows it.${story ? " An area of the story." : ""}`,
    locks: cores ? `Protected. The first time it takes these Virus Cores: ${cores.join(", ")}.` : null,
    field: story?.ownMap
      ? "A map of its own, with no portals."
      : `${FIELDS[fieldType]}, ${sky(area)}, which makes its element ${element}. ${portals(area)}`,
    dungeon: below(volume, area),
  };
}

const sky = ({ fieldType, weather }: Area): string => (fieldType === 5 || fieldType === 6 ? SNOWY : SKIES)[weather];

/** The portals of a field, and the foes: they come out of these, and where a place has none they stand in the open. */
function portals({ story, fieldType, portalOffset, foeLevel }: Area): string {
  const foes = `up to level ${foeLevel}.`;
  if (fieldType === LAKE) return `Foes ${foes}`;
  if (portalOffset === NO_PORTALS) return "No portals.";
  // Each of the sixteen places of a story's field has one, but for the first field of all, which is a lesson.
  if (story) return story.area === LESSON ? "No portals but the story's." : `16 portals, foes ${foes}`;
  return `${[4, 8, 12][portalOffset]} portals, foes ${foes}`;
}

function below(volume: Volume, area: Area): string {
  const { story } = area;
  const foes = `foes up to level ${area.foeLevelBelow}.`;
  if (!story) {
    const [least, most] = rooms(volume, area)!;
    return `${floors(area.floors)}, ${least} to ${most} rooms on ${area.floors === 1 ? "it" : "each"}, ${foes}`;
  }
  return story.floors === null ? "None." : `${floors(story.floors)}, ${story.rooms} rooms in all, ${foes}`;
}

/** The games an area can be entered in. */
export function when(games: Volume[], server: number, words: Address): string {
  const first = firstOf(games, server, words);
  if (first < 0) return "None gives all three keywords.";
  const name = called(games[first].tables.volume);
  const later = games.slice(first + 1);
  if (!later.length) return `${name}.`;
  const carried = later.some((v) => words.some((id) => v.words.get(id)!.held === "carried"));
  if (carried) return `${name}, and the later ones with a save carried over.`;
  return first ? `${name} and every later one.` : "Any of the four.";
}

/** Where its statue is. */
export function statue(area: Area): string {
  if (area.statue === "none") return "None";
  const on = area.story?.statues.length ? area.story.statues.map((s) => s.floor) : [area.floors];
  const where = `on floor ${[...new Set(on)].join(" and ")}`;
  if (area.statue === "zeit") return `A Zeit statue ${where}, a race against the clock with prizes of its own`;
  return `${where[0].toUpperCase()}${where.slice(1)}`;
}

/** What stands in the place of the treasure where there is none to list, and the floors that make it so. */
export function bare(volume: Volume, area: Area): { says: string; term: Term } | null {
  const { story, floors: n } = area;
  const term = (number: number, why: string, from: string): Term => ({ sign: "", number, why, from });
  if (area.statue === "gott") return null;
  if (area.statue === "zeit") {
    return { says: "A Zeit statue", term: term(n, "floors, and the statue is on the last", volume.words.get(area.words[0])!.text) };
  }
  const from = story?.ownMap ? "a map of its own" : story ? "set by the story" : (setBy(volume, area.words, "fieldType")?.text ?? "all three together");
  if (story?.floors === null) return { says: "No statue", term: term(0, "floors, so no place for a statue", from) };
  return { says: "No statue", term: term(n, n === 1 ? "floor, with no statue on it" : "floors, with no statue on any", from) };
}

/** One number of the sum that comes to the statue's place in the list. */
export interface Term {
  /** Whether it is added or taken away; nothing before the first. */
  sign: "" | "+" | "−";
  number: number;
  why: string;
  /** The keyword it is from. */
  from: string;
}

/** The word each attribute is taken from; none where the seed gives it. */
export function setBy(volume: Volume, address: Address, key: keyof Attributes): Word | null {
  const words = address.map((id) => volume.words.get(id)!).filter((w) => w.sets[key] !== undefined);
  // Of equals the later slot counts.
  return words.reduce<Word | null>((best, w) => (!best || w.priority >= best.priority ? w : best), null);
}

/** The sum of an area, as the game adds it up. */
export function sum(volume: Volume, area: Area): Term[] {
  const term = (n: number, why: string, from = ""): Term => ({ sign: n < 0 ? "−" : "+", number: Math.abs(n), why, from });
  const by = (key: keyof Attributes) => setBy(volume, area.words, key)?.text ?? "all three together";
  const perFloor = (from: string) => term(area.floors, "1 for each floor", from);
  if (area.story) return [{ ...term(area.place - area.floors, "set by the story"), sign: "" }, perFloor("")];
  // Not the level the gate shows, which is of the foes: a step along the lists, never seen in the game.
  const steps = area.areaLevel - 1;
  return [
    { ...term(10, "to begin with"), sign: "" },
    term(25 * steps, `${steps} × 25, tier ${area.areaLevel} of 5`, by("areaLevel")),
    term(area.treasureOffset, "for its treasure", by("treasureOffset")),
    perFloor(by("dungeonSize")),
  ];
}

/** What the place the sum comes to means: the five the statue draws one of, which all but the list's end cuts short. */
export function draws(area: Area): string {
  const { place } = area;
  if (place >= LAST_PLACE) return `The list ends at ${LAST_PLACE}, so it is always the last`;
  const last = place + 4 - LAST_PLACE + 1;
  if (last > 1) return `One of ${place} to ${LAST_PLACE}, and ${last} in 5 the last`;
  return `One of ${place} to ${place + 4}, each as likely`;
}
