/** One volume's tables, as `data/VOLUME.json` has them. `data/README.md` says what each is. */
export interface Tables {
  volume: string;
  servers: Server[];
  elements: string[];
  /** The element by field type (0-10) and weather (0-9). */
  elementOf: number[][];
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
  /** The other lists of 130, by server and element: a treasure box's, a trapped one's, and the barrels' and jars'. */
  boxes: number[][][];
  trapped: number[][][];
  breakables: number[][][];
  /** By server: what is left in a trapped box that was opened with its trap set. */
  sprung: number[][];
  foods: Foods;
  /** The field types with a lake in the field, and a Spring of Myst in the lake. */
  springs: number[];
  /** By server and list (an element, or 6 for a story area) the foes from weak to strong, of which an area has three neighbours. */
  foeLists: number[][][];
  foes: Record<string, Foe>;
  items: Record<string, Item>;
}

/** What Grunties eat, by item code. */
export interface Foods {
  /** By field type: what lies in the field, null for the lake, and what is in the box places of its dungeon. */
  field: (number | null)[];
  dungeon: number[];
  lake: number;
  /** In any dungeon. */
  egg: number;
}

export interface Foe {
  name: string;
  level: number;
  hp: number;
  /** What its Protect takes before it breaks; null where it has none. */
  protect: number | null;
  /** Its defence against each element. */
  elements: number[];
  /** What a Data Drain makes of it. */
  drains: [common: number, uncommon: number, rare: number];
}

/** What the games make their dungeons from, as `data/dungeons.json` has it: one for all four. */
export interface Dungeons {
  /** By field type: the type of its dungeon, and for the lake that of the lake and of the dungeon below. */
  types: [first: number, second: number][];
  /** The places a room can have, in the order the game rolls for them. It keeps one where a roll of 100 is not below the number. */
  places: [kind: "box" | "portal" | "statue" | "symbol", from: number][];
  /** The rooms there are: the shape of each, and where in it each of those places is, x and y in turn. */
  models: [shape: number, spots: number[][]][];
  /** By dungeon type the small, the medium, the large rooms, and the large ones of all but Infection's first servers. */
  rooms: Record<string, [exits: number, models: number[]][][]>;
  /** By dungeon type the room of its statue, by its one way out. */
  statues: Record<string, Record<string, number>>;
  shapes: Shape[];
}

/**
 * The ground of a room from above, in squares of the game's own map: loops, each a corner and then how far along
 * and how far down in turn. A hole goes round the other way. With it the place of its stairs, if it has any.
 */
export type Shape = [loops: number[][], stairs?: number[]];

/** A room of a floor: its first cell and how many it is wide and deep, the ways out, its shape, and where things are in it. */
export type RoomRow = [x: number, y: number, cells: number, exits: number, shape: number, boxes: number[], portals: number[], statue: number[]];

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
  /** Its floors, room by room. */
  plan?: RoomRow[][];
  /** The Grunty food of its dungeon where it is not the one of its field type. */
  dungeonFood?: number;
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
