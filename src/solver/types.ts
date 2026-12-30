/** One volume's tables, as `data/VOLUME.json` has them. `data/README.md` says what each is. */
export interface Tables {
  volume: string;
  servers: Server[];
  elements: string[];
  /** The element by field type (0-10) and weather (0-9). */
  elementOf: number[][];
  /** By field type: whether the dungeon is a spring's, of one floor and with no statue. */
  springDungeon: boolean[];
  /** Floors and rooms by dungeon size (0-10). */
  dungeonSizes: [floors: number, rooms: number][];
  words: Word[];
  stories: Story[];
  statue: {
    /** By server and element, 130 item codes from weak to strong. */
    first: number[][][];
    /** By server, 130 item codes: the second and the third item. */
    extras: number[][];
  };
  /** The highest foe level by server, list (an element, or 6 for a story area) and place. */
  foeLevels: number[][][];
  items: Record<string, Item>;
}

export interface Server {
  id: number;
  name: string;
  symbol: string;
}

export type Slot = "A" | "B" | "C";

export interface Word {
  id: number;
  slot: Slot;
  text: string;
  /** Where two of the three set the same thing, the higher one's counts. */
  priority: number;
  /**
   * Held from a new game on, given by the volume's story, or by an earlier volume's and carried over with its
   * save. Null for one that comes later.
   */
  held: "start" | "story" | "carried" | null;
  sets: Partial<Attributes>;
}

/** What makes an area. A word sets some of these, the seed the rest. */
export interface Attributes {
  fieldType: number;
  dungeonSize: number;
  weather: number;
  ground: number;
  objects: number;
  areaLevel: number;
  enemyOffset: number;
  treasureOffset: number;
  portalOffset: number;
}

/** An area of the story: fixed, and only on its own server. */
export interface Story {
  area: number;
  server: number;
  words: Address;
  /** Of its dungeon; null where it has none. */
  floors: number | null;
  /** The rooms on all of them together. */
  rooms?: number;
  /** Set where it is one of the story's own maps, built by hand, and not a field made from its numbers. */
  ownMap?: true;
  /** The virus cores its gate takes before it opens, and how many of each. */
  locks?: [core: string, count: number][];
  statues: { floor: number; item: number | null }[];
  portalOffset?: number;
  enemyPlace?: number;
  treasurePlace?: number;
  fieldType?: number;
  weather?: number;
}

export interface Item {
  name: string;
  kind: string;
  /** An armour's, 1 to 3: the heavier, the fewer classes wear it. */
  weight: number | null;
}

/** Three word ids, one of each slot. */
export type Address = [a: number, b: number, c: number];
