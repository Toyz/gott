import {
  type Address, type Area, type Attributes, DOWN, type Floor, LAKE, LAST_PLACE, LESSON, type List, NO_PORTALS, type Volume, type Word, firstOf, way,
} from "../solver";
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

/** What an area can be asked for, in the order it is offered. */
export const SHOWN = ["statue", "boxes", "trapped", "breakables", "foes"] as const;
export type Shown = (typeof SHOWN)[number];
export const SAYS: Record<Shown | "food", string> = {
  statue: "Statue",
  boxes: "Boxes",
  trapped: "Trapped boxes",
  breakables: "Barrels",
  foes: "Foes",
  food: "Lying about",
};

export const floors = (n: number): string => (n === 1 ? "1 floor" : `${n} floors`);
const rooms = (n: number): string => (n === 1 ? "1 room" : `${n} rooms`);
export const and = (all: string[], word = "and"): string => all.join(", ").replace(/, ([^,]*)$/, ` ${word} $1`);

/** The place a number stands for, as it goes on in a sentence. */
export function spot(area: { fieldType: number }, floor: number): string {
  if (floor) return `on floor ${floor}`;
  return area.fieldType === LAKE ? "on the lake" : "in the field";
}

/** The skies by the number an area has for its weather: where it snows, and everywhere else. */
const SNOWY = ["light snow by day", "light snow in the evening", "light snow at night", "light snow by day", "heavy snow by day", "heavy snow at night"];
const SKIES = ["a clear day", "a clear evening", "a clear night", "a cloudy day", "rain by day", "rain at night", "a storm by day", "a storm at night"];

/** What an area is like: as the gate has it and what the gate takes, its field, its dungeon, and what is for whom in it. */
export interface Facts {
  gate: string;
  locks: string | null;
  field: string;
  dungeon: string;
  weapons: string | null;
  food: string | null;
  spring: string | null;
}

export function facts(volume: Volume, area: Area, dungeon = volume.dungeon(area)): Facts {
  const { story, fieldType } = area;
  const element = volume.tables.elements[area.element];
  const cores = story?.locks?.map(([core, n]) => `${n}\u00a0${core.replace("Virus Core ", "")}`);
  return {
    gate: `Level ${area.foeLevel}, ${element}, as the Chaos Gate shows it.${story ? " An area of the story." : ""}`,
    locks: cores ? `Protected. The first time it takes these Virus Cores: ${cores.join(", ")}.` : null,
    field: story?.ownMap
      ? "A map of its own, with no portals."
      : `${FIELDS[fieldType]}, ${sky(area)}, which makes its element ${element}. ${portals(volume, area)}`,
    dungeon: below(volume, area, dungeon),
    weapons: weapons(volume, area),
    food: food(volume, area),
    spring: spring(volume, area),
  };
}

const sky = ({ fieldType, weather }: Area): string => (fieldType === 5 || fieldType === 6 ? SNOWY : SKIES)[weather];

/** The portals of a field, and the foes: they come out of these, and where a place has none they stand in the open. */
function portals(volume: Volume, area: Area): string {
  const { story, fieldType, portalOffset } = area;
  const foes = `of ${levels(volume.levels(area, [0]))}.`;
  if (fieldType === LAKE) return `Foes ${foes}`;
  if (portalOffset === NO_PORTALS) return "No portals.";
  // Each of the sixteen places of a story's field has one, but for the first field of all, which is a lesson.
  if (story) return story.area === LESSON ? "No portals but the story's." : `16 portals, foes ${foes}`;
  return `${portalsOf(portalOffset)} portals, foes ${foes}`;
}

const levels = ([low, high]: [number, number]): string => (low === high ? `level ${high}` : `levels ${low} to ${high}`);

const portalsOf = (offset: number): number => [4, 8, 12][offset];

/** How many portals its field has; 0 where that is not a field to draw them in. */
export function fieldPortals({ story, fieldType, portalOffset }: Area): number {
  if (fieldType === LAKE || portalOffset === NO_PORTALS || story?.ownMap || story?.area === LESSON) return 0;
  return story ? 16 : portalsOf(portalOffset);
}

function below(volume: Volume, area: Area, dungeon: Floor[]): string {
  if (!dungeon.length) return "None.";
  const all = dungeon.reduce((n, floor) => n + floor.length, 0);
  return `${floors(dungeon.length)}, ${rooms(all)} in all, foes of ${levels(volume.levels(area, dungeon.map((_, i) => i + 1)))}.`;
}

/** The six classes, by the weapon each has. */
const CLASSES = ["Twin Blade", "Blademaster", "Heavy Blade", "Heavy Axe", "Long Arm", "Wavemaster"];

/** Whose weapons a list has, the most of them first. */
function classes(volume: Volume, list: number[]): [name: string, count: number][] {
  const kinds = list.map((code) => volume.tables.items[code]?.kind);
  return CLASSES.map((name): [string, number] => [name, kinds.filter((k) => k === name).length])
    .filter(([, n]) => n)
    .sort((a, b) => b[1] - a[1]);
}

/** Whose weapons there are in an area, which its element and its server decide. */
function weapons(volume: Volume, area: Area): string | null {
  if (placeOf(volume, area, "trapped", 0) === null) return null;
  const says = (list: List): string => {
    const all = classes(volume, volume.list(area, list));
    if (all.length === CLASSES.length) return "every class";
    const [most] = all;
    const few = all.filter(([, n]) => n * 2 < most[1]).map(([name]) => name);
    const many = all.filter(([, n]) => n * 2 >= most[1]).map(([name]) => name);
    return few.length ? `${many.join(", ")} and a few ${and(few)}` : and(many);
  };
  const trapped = says("trapped");
  if (area.statue !== "gott") return `${capital(trapped)}, in trapped boxes.`;
  const statue = says("statue");
  return statue === trapped
    ? `${capital(statue)}, in the statue and in trapped boxes.`
    : `${capital(statue)} in the statue, ${trapped} in trapped boxes.`;
}

/** The food for Grunties that lies about, and in the box places of the dungeon. */
function food(volume: Volume, area: Area): string | null {
  const { items, foods } = volume.tables;
  const { field, dungeon } = volume.foods(area);
  const on = field === null ? "" : area.fieldType === LAKE ? `3 in 10 box places of the lake have ${items[field].name}. ` : `${items[field].name} in the field. `;
  const under = dungeon === null ? "" : `In the dungeon 1 in 5 box places has ${items[dungeon].name} instead, and 1 in 10 a ${items[foods.egg].name}.`;
  return (on + under).trim() || null;
}

/** Whether a Spring of Myst is there, and what it does to what is thrown in, which goes by the sky. */
function spring(volume: Volume, area: Area): string | null {
  const { fieldType, weather, story } = area;
  if (story?.ownMap || !(fieldType === LAKE || volume.tables.springs.includes(fieldType))) return null;
  const where = fieldType === LAKE ? "On the lake" : "In the field";
  const [up, down] = weather > 3 ? ["armour", "a weapon"] : ["a weapon", "armour"];
  if (weather === 1 || weather === 2) return `${where}. Throw in a weapon or armour and answer Neither: it comes back one rank higher.`;
  return `${where}. Throw in ${up} and answer Neither: it comes back two ranks higher. ${capital(down)} comes back one rank lower.`;
}

const capital = (text: string): string => text[0].toUpperCase() + text.slice(1);

/** What stands over the drawing of a floor: its rooms, and how many one goes through at the least, the first and the last with them. */
export function told(floor: Floor): string[] {
  const path = way(floor).length;
  if (!path) return [rooms(floor.length)];
  return [rooms(floor.length), `${path} to the ${floor.some((r) => r.exits & DOWN) ? "stairs" : "statue"}`];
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

/** Which statue it has, and where. There are six Gott statues, one for each element. */
export function statue(volume: Volume, area: Area): string {
  if (area.statue === "none") return "None";
  const on = area.story?.statues.length ? area.story.statues.map((s) => s.floor) : [area.floors];
  const where = `on floor ${[...new Set(on)].join(" and ")}`;
  if (area.statue === "zeit") return `A Zeit statue ${where}, a race against the clock with prizes of its own`;
  return `The Gott statue of ${volume.tables.elements[area.element]}, ${where}`;
}

/** Whether there is any of it in the field, 0, or on a floor. */
export const has = (volume: Volume, area: Area, shown: Shown, floor: number): boolean =>
  shown === "foes" ? volume.open(area, floor) : volume.gives(area, shown, floor);

/** The place an area's things are told of: the one asked for if they are there, else the nearest to it that has them; null for none. */
export function placeOf(volume: Volume, area: Area, shown: Shown, asked: number): number | null {
  const all = Array.from({ length: area.floors + 1 }, (_, floor) => floor).filter((floor) => has(volume, area, shown, floor));
  if (!all.length) return null;
  return all.reduce((best, floor) => (Math.abs(floor - asked) < Math.abs(best - asked) ? floor : best));
}

/** What to list of a place one goes to: the same as before if it is there too, else the first of these that is; null where there is nothing. */
export const listAt = (volume: Volume, area: Area, shown: Shown, floor: number): Shown | null =>
  [shown, "boxes" as const, "foes" as const].find((id) => has(volume, area, id, floor)) ?? null;

/** What stands in the place of a list where there is none to show, and the floors that make it so. */
export function bare(volume: Volume, area: Area, shown: Shown = "statue"): { says: string; term: Term } | null {
  const { story, floors: n } = area;
  const term = (number: number, why: string, from: string): Term => ({ sign: "", number, why, from });
  const from = story?.ownMap ? "a map of its own" : "set by the story";
  if (shown !== "statue") {
    if (placeOf(volume, area, shown, n) !== null) return null;
    if (shown === "breakables") return { says: "None here", term: term(n, n ? "floors, for a lesson" : "floors, and they stand on those alone", from) };
    return { says: shown === "foes" ? "No foes but the story's" : "No boxes but the story's", term: term(0, "portals, and no dungeon", from) };
  }
  if (area.statue === "gott") return null;
  if (area.statue === "zeit") {
    return { says: "A Zeit statue", term: term(n, "floors, and the statue is on the last", volume.words.get(area.words[0])!.text) };
  }
  if (story?.floors === null) return { says: "No statue", term: term(0, "floors, so no place for a statue", from) };
  return { says: "No statue", term: term(n, n === 1 ? "floor, with no statue on it" : "floors, with no statue on any", from) };
}

/** One number of the sum that comes to a place in a list. */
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

/** The place in the list an area comes to on a floor, as the game adds it up. */
export function sum(volume: Volume, area: Area, shown: Shown = "statue", floor = area.floors): Term[] {
  const term = (n: number, why: string, from = ""): Term => ({ sign: n < 0 ? "−" : "+", number: Math.abs(n), why, from });
  const by = (key: keyof Attributes) => setBy(volume, area.words, key)?.text ?? "all three together";
  const foes = shown === "foes";
  const [start, offset, key] = foes
    ? ([area.foes, area.enemyOffset, "enemyOffset"] as const)
    : ([area.treasure, area.treasureOffset, "treasureOffset"] as const);
  const more = (foes ? volume.foePlace(area, floor) : volume.place(area, floor)) - start;
  const lake = area.fieldType === LAKE;
  const down =
    shown === "statue"
      ? term(more, "1 for each floor", area.story ? "" : by("dungeonSize"))
      : floor
        ? term(more, floor === 1 ? "for floor 1" : `1 for each floor down`, floor === 1 ? "" : `floor ${floor}`)
        : lake
          ? term(more, more ? "a lake is like floor 1" : "for the lake", by("fieldType"))
          : term(more, "for the field");
  if (area.story) return [{ ...term(start, "set by the story"), sign: "" }, down];
  // Not the level the gate shows, which is of the foes: a step along the lists, never seen in the game.
  const steps = area.areaLevel - 1;
  return [
    { ...term(10, "to begin with"), sign: "" },
    term(25 * steps, `${steps} × 25, tier ${area.areaLevel} of 5`, by("areaLevel")),
    term(offset, foes ? "for its foes" : "for its treasure", by(key)),
    down,
  ];
}

/** What the place the sum comes to means: the five one is drawn of, which all but the list's end cuts short. */
export function draws(place: number): string {
  if (place >= LAST_PLACE) return `The list ends at ${LAST_PLACE}, so it is always the last`;
  const last = place + 4 - LAST_PLACE + 1;
  if (last > 1) return `One of ${place} to ${LAST_PLACE}, and ${last} in 5 the last`;
  return `One of ${place} to ${place + 4}, each as likely`;
}

/** What comes more often than the rest, as the list has it in more than one of the five places; null where it has not. */
export function again(volume: Volume, drawn: number[]): string | null {
  const times = [...new Set(drawn)].map((code) => ({ code, n: drawn.filter((c) => c === code).length })).filter(({ n }) => n > 1);
  if (!times.length) return null;
  const says = times.map(({ code, n }, i) => `${n}${i ? "" : ` of these ${drawn.length}`} are ${volume.tables.items[code]?.name ?? "nothing"}`);
  return `The game's own list repeats itself: ${and(says)}.`;
}

/** What a foe is weak against, and what strong; nothing for one that is the same to all. */
export function against(volume: Volume, elements: number[]): string {
  const [least, most] = [Math.min(...elements), Math.max(...elements)];
  if (least === most) return "weak to no element";
  const { elements: names } = volume.tables;
  return `weak to ${names[elements.indexOf(least)]}, strong against ${names[elements.indexOf(most)]}`;
}
