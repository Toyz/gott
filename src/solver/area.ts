import type { Address, Attributes, Story, Tables, Word } from "./types";

/** The first word that gives a dungeon four floors and a Zeit statue in the Gott statue's place. */
export const ZEIT_WORD = 131;
/** The last place of a list; whatever would be past it falls on it. */
export const LAST_PLACE = 129;
/** The list of foes a story area draws from. */
const STORY_FOES = 6;
/** What a story area has where the table names no place for its treasure. */
const NO_PLACE = 255;

export interface Area extends Attributes {
  server: number;
  words: Address;
  story: Story | null;
  element: number;
  /** The floors of the dungeon. The statue is on the last. */
  floors: number;
  /** What the statue is: the first word can make it a Zeit statue, and a spring has none. */
  statue: "gott" | "zeit" | "none";
  /** The first of the five places the statue's item is drawn from. */
  place: number;
  /** The level the gate shows: the strongest foe of the field. */
  foeLevel: number;
  /** The strongest foe of the last floor. */
  foeLevelBelow: number;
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

/** What the seed gives where no word says otherwise. */
export function fromSeed(words: Address): Attributes {
  const next = randoms(seedOf(words));
  const roll = (sides: number) => next.next().value % sides;
  // The field's own seed, and the dungeons' three.
  for (let i = 0; i < 4; i++) roll(1);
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

/** A volume's tables with what is looked up in them. */
export class Volume {
  readonly words: ReadonlyMap<number, Word>;
  readonly #stories: ReadonlyMap<string, Story>;

  constructor(readonly tables: Tables) {
    this.words = new Map(tables.words.map((w) => [w.id, w]));
    this.#stories = new Map(tables.stories.map((s) => [this.#key(s.server, s.words), s] as const).reverse());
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

    const spring = !story && tables.springDungeon[made.fieldType];
    const zeit = !spring && words[0] === ZEIT_WORD;
    const floors = story?.floors ?? (spring ? 1 : zeit ? 4 : tables.dungeonSizes[made.dungeonSize][0]);
    const element = tables.elementOf[made.fieldType][made.weather];
    const byLevel = 25 * (made.areaLevel - 1) + 10;
    const treasure = story ? (story.treasurePlace ?? NO_PLACE) : byLevel + made.treasureOffset;
    const foes = tables.foeLevels[server][story ? STORY_FOES : element];
    const foePlace = Math.max(story?.enemyPlace ?? byLevel + made.enemyOffset, 0);
    return {
      ...made,
      server,
      words,
      story,
      element,
      floors,
      statue: spring || (story && !story.statues.length) ? "none" : zeit ? "zeit" : "gott",
      place: treasure + floors,
      foeLevel: foes[Math.min(foePlace, foes.length - 1)],
      foeLevelBelow: foes[Math.min(foePlace + floors, foes.length - 1)],
    };
  }

  /** The five items the statue draws its first from, and the five of each of the other two. */
  treasure(area: Area): { first: number[]; extras: number[] } {
    const five = (list: number[]) => Array.from({ length: 5 }, (_, i) => list[Math.min(area.place + i, LAST_PLACE)]);
    const { first, extras } = this.tables.statue;
    const set = area.story?.statues.find((s) => s.item !== null)?.item;
    return {
      first: set == null ? five(first[area.server][area.element]) : [set],
      extras: five(extras[area.server]),
    };
  }
}
