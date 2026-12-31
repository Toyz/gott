import { type Floor, generate, roomOf } from "./dungeon";
import type { Address, Attributes, Dungeons, Story, Tables, Word } from "./types";

/** The first word that gives a dungeon four floors and a Zeit statue in the Gott statue's place. */
export const ZEIT_WORD = 131;
/** The last place of a list; whatever would be past it falls on it. */
export const LAST_PLACE = 129;
/** The kind of field that is none: a lake, with the dungeon under it. */
export const LAKE = 4;
/** What a story area has for its portals where its field has none. */
export const NO_PORTALS = 3;
/** The list of foes a story area draws from. */
const STORY_FOES = 6;
/** What a story area has where the table names no place for its treasure. */
const NO_PLACE = 255;

/** Bursting Passed Over Aqua Field, where one learns to play. */
export const LESSON = 14;

/** The lists an area gives items by: the statue's first and the two that come with it, and what else can be opened there. */
export const LISTS = ["statue", "extras", "boxes", "trapped", "sprung", "breakables"] as const;
export type List = (typeof LISTS)[number];

export interface Area extends Attributes {
  server: number;
  words: Address;
  story: Story | null;
  element: number;
  /** The floors of the dungeon. The statue is on the last. */
  floors: number;
  /** What the statue is: the first word can make it a Zeit statue, and a story area without one has none. */
  statue: "gott" | "zeit" | "none";
  /** Where the field stands on the lists of items, and on the list of foes. Each floor down is one further. */
  treasure: number;
  foes: number;
  /** The first of the five places the statue's item is drawn from. */
  place: number;
  /** The level the gate shows: the strongest foe of the field. That Infection's lakes have the next ones it does not say. */
  foeLevel: number;
}

/** The game's random numbers for an area. The words are the seed. */
export function* randoms(seed: number): Generator<number, never> {
  let s = seed >>> 0;
  for (;;) {
    s = ((Math.imul(s, 109) + 1021) >>> 0) % 0xfffffffe;
    yield s;
  }
}

export const seedOf = ([a, b, c]: Address): number => (a * 1_000_000 + b * 1_000 + c) >>> 0;

/** The weathers a kind of field has; any other becomes its nearest or the first. */
export function heldWeather(fieldType: number, weather: number): number {
  if (fieldType === 5 || fieldType === 6) {
    if (weather >= 8) return weather - 4;
    return weather < 4 ? weather : 0;
  }
  const kinds = fieldType < 5 ? 4 : 8;
  return weather < kinds ? weather : 0;
}

/** The seeds of the field and of the three dungeons an area can have, which are drawn before all else. */
function seeds(next: Generator<number, never>): { field: number; dungeons: number[] } {
  const field = next.next().value;
  return { field, dungeons: [0, 1, 2].map(() => next.next().value) };
}

/** What the seed gives where no word says otherwise. */
export function fromSeed(words: Address): Attributes {
  const next = randoms(seedOf(words));
  const roll = (sides: number) => next.next().value % sides;
  seeds(next);
  const fieldType = roll(11);
  return {
    fieldType,
    weather: heldWeather(fieldType, roll(10)),
    dungeonSize: roll(10) + 1,
    ground: roll(3),
    objects: roll(3),
    areaLevel: roll(5) + 1,
    enemyOffset: roll(20) - 9,
    treasureOffset: roll(20) - 9,
    portalOffset: roll(3),
  };
}

/** The words with the one that counts most last. Of equals the later slot counts. */
export const byPriority = (words: Word[]): Word[] => [...words].sort((a, b) => a.priority - b.priority);

/** How much further on its lists a floor is than the field. A lake is as deep as the first floor. */
const deep = (area: Area, floor: number): number => (floor || area.fieldType === LAKE ? Math.max(floor, 1) : 0);

/** A volume's tables with what is looked up in them. */
export class Volume {
  readonly words: ReadonlyMap<number, Word>;
  readonly #stories: ReadonlyMap<string, Story>;

  constructor(
    readonly tables: Tables,
    readonly dungeons: Dungeons,
  ) {
    this.words = new Map(tables.words.map((w) => [w.id, w]));
    this.#stories = new Map(tables.stories.map((s) => [this.#key(s.server, s.words), s] as const).reverse());
  }

  /** Whether it is the first of the four, which has a few rules of its own. */
  get infection(): boolean {
    return this.tables.volume === "infection";
  }

  /** The game knows a story area by its words' texts, and two words can have the same. */
  #key(server: number, words: Address): string {
    return [server, ...words.map((id) => this.words.get(id)?.text ?? "?")].join("/");
  }

  story(server: number, words: Address): Story | null {
    return this.#stories.get(this.#key(server, words)) ?? null;
  }

  /** The story area the words are on the one server it is on, if the volume opens that. Elsewhere they make an ordinary one. */
  home(words: Address): Story | null {
    return this.tables.servers.map(({ id }) => this.story(id, words)).find((s) => s) ?? null;
  }

  /** The area three words make on a server, or null for a word that is not in its slot. */
  area(server: number, words: Address): Area | null {
    const three = words.map((id) => this.words.get(id));
    if (three.some((w, i) => w?.slot !== "ABC"[i])) return null;
    const { tables } = this;
    const made: Attributes = Object.assign(fromSeed(words), ...byPriority(three as Word[]).map((w) => w.sets));
    const story = this.story(server, words);
    if (story) {
      made.fieldType = story.fieldType ?? made.fieldType;
      made.weather = story.weather ?? made.weather;
      made.portalOffset = story.portalOffset ?? made.portalOffset;
      made.enemyOffset = story.enemyPlace ?? made.enemyOffset;
      made.treasureOffset = story.treasurePlace ?? made.treasureOffset;
    }
    made.weather = heldWeather(made.fieldType, made.weather);
    if (made.dungeonSize >= tables.dungeonSizes.length) made.dungeonSize = 1;

    const zeit = words[0] === ZEIT_WORD;
    const floors = story ? (story.floors ?? 0) : zeit ? 4 : tables.dungeonSizes[made.dungeonSize][0];
    const byLevel = 25 * (made.areaLevel - 1) + 10;
    const treasure = story ? (story.treasurePlace ?? NO_PLACE) : byLevel + made.treasureOffset;
    const area: Area = {
      ...made,
      server,
      words,
      story,
      element: tables.elementOf[made.fieldType][made.weather],
      floors,
      statue: story && !story.statues.length ? "none" : zeit ? "zeit" : "gott",
      treasure,
      foes: Math.max(story?.enemyPlace ?? byLevel + made.enemyOffset, 0),
      place: treasure + floors,
      foeLevel: 0,
    };
    area.foeLevel = this.levelAt(this.foeList(area), area.foes);
    return area;
  }

  /** One of the area's lists, 130 item codes from weak to strong. */
  list(area: Area, list: List): number[] {
    const { statue, sprung, ...tables } = this.tables;
    if (list === "statue") return statue.first[area.server][area.element];
    if (list === "extras") return statue.extras[area.server];
    if (list === "sprung") return sprung[area.server];
    return tables[list][area.server][area.element];
  }

  /** The five items one is drawn of in the field, 0, or on a floor, each as likely. */
  draws(area: Area, list: List, floor: number): number[] {
    const all = this.list(area, list);
    return Array.from({ length: 5 }, (_, i) => all[Math.min(this.place(area, floor) + i, LAST_PLACE)]);
  }

  /** The first of the five places. */
  place(area: Area, floor: number): number {
    return area.treasure + deep(area, floor);
  }

  /** The five items the statue draws its first from, and the five of each of the other two. */
  treasure(area: Area): { first: number[]; extras: number[] } {
    const set = area.story?.statues.find((s) => s.item !== null)?.item;
    return {
      first: set == null ? this.draws(area, "statue", area.floors) : [set],
      extras: this.draws(area, "extras", area.floors),
    };
  }

  /** The list of the area's foes. */
  foeList(area: Area): number[] {
    return this.tables.foeLists[area.server][area.story ? STORY_FOES : area.element];
  }

  /** The first of its three places on it in the field, 0, or on a floor. From Mutation on a lake is no further than a field. */
  foePlace(area: Area, floor: number): number {
    return this.foeStart(this.foeList(area), area.foes + (floor || this.infection ? deep(area, floor) : 0));
  }

  /** At its end the list has three left. Infection goes on to its last, and has that twice or three times. */
  foeStart(list: number[], place: number): number {
    return Math.min(place, list.length - (this.infection ? 1 : 3));
  }

  /** The three foes from a place on. */
  three(list: number[], place: number): number[] {
    const start = this.foeStart(list, place);
    return [0, 1, 2].map((i) => list[Math.min(start + i, list.length - 1)]);
  }

  foes(area: Area, floor: number): number[] {
    return this.three(this.foeList(area), this.foePlace(area, floor));
  }

  strongest(area: Area, floor: number): number {
    return this.levelAt(this.foeList(area), this.foePlace(area, floor));
  }

  /** The highest level among the three foes from a place on. */
  levelAt(list: number[], place: number): number {
    return Math.max(0, ...this.three(list, place).map((id) => this.tables.foes[id].level));
  }

  /** The lowest and the highest level of the foes in all of these places. */
  levels(area: Area, floors: number[]): [low: number, high: number] {
    const all = floors.flatMap((floor) => this.foes(area, floor)).map((id) => this.tables.foes[id].level);
    return [Math.min(...all), Math.max(...all)];
  }

  /** Whether there is anything to open or to fight in the field, 0, or on a floor. */
  open(area: Area, floor: number): boolean {
    if (floor) return floor <= area.floors;
    // In a field all of it comes from the portals, and on a lake it lies in its rooms.
    return area.fieldType === LAKE || !(area.story?.ownMap || area.portalOffset === NO_PORTALS || area.story?.area === LESSON);
  }

  /** Whether a list gives anything there. */
  gives(area: Area, list: List, floor: number): boolean {
    if (list === "statue" || list === "extras") return area.statue === "gott" && floor === area.floors;
    // Barrels and jars stand in the rooms of a dungeon, but not where one learns to play.
    if (list === "breakables") return floor > 0 && floor <= area.floors && area.story?.area !== LESSON;
    return this.open(area, floor);
  }

  /** The Grunty food of the field, or the lake, and of the dungeon; null where there is none. */
  foods(area: Area): { field: number | null; dungeon: number | null } {
    const { field, dungeon, lake } = this.tables.foods;
    const { fieldType, story } = area;
    return {
      field: fieldType === LAKE ? lake : story?.ownMap ? null : field[fieldType],
      dungeon: area.floors ? (story?.dungeonFood ?? dungeon[fieldType]) : null,
    };
  }

  /** The rooms of the dungeon, floor by floor. */
  dungeon(area: Area): Floor[] {
    if (area.story?.plan) return area.story.plan.map((floor) => floor.map((room) => roomOf(this.dungeons, room)));
    return area.floors ? this.#made(area, area.fieldType === LAKE ? 1 : 0, area.floors) : [];
  }

  /** The rooms of the lake, where that is what the gate leads to. */
  lake(area: Area): Floor | null {
    return area.fieldType === LAKE ? this.#made(area, 0, 1)[0] : null;
  }

  /** One of the area's two dungeons, of which the first is the lake where there is one. */
  #made(area: Area, which: 0 | 1, floors: number): Floor[] {
    const { dungeonSizes } = this.tables;
    return generate(this.dungeons, {
      seed: seeds(randoms(seedOf(area.words))).dungeons[which],
      type: this.dungeons.types[area.fieldType][which],
      floors,
      rooms: dungeonSizes[area.dungeonSize][1],
      lake: area.fieldType === LAKE && which === 0,
      server: area.server,
      infection: this.infection,
    });
  }
}
