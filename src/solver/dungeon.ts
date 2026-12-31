import type { Dungeons, RoomRow, Shape } from "./types";

/** The ways out of a room, a bit each. */
export const NORTH = 1;
export const SOUTH = 2;
export const WEST = 4;
export const EAST = 8;
export const UP = 16;
export const DOWN = 32;
const SIDES = [NORTH, SOUTH, WEST, EAST];
const ANY_SIDE = 15;

export interface Room {
  /** Its first cell, and how many it is wide and deep: 4, 8 or 16. */
  x: number;
  y: number;
  cells: number;
  exits: number;
  shape: Shape;
  /** The places for a treasure box, of which some have food instead, and the portals. */
  boxes: Spot[];
  portals: Spot[];
  /** Where the statue stands, or on a lake the spring, if it is in here. */
  statue: Spot | null;
}

/** A place in a room, in squares from the corner its shape is told from. */
export type Spot = [x: number, y: number];

export type Floor = Room[];

/** The tables have tenths of a square. */
export const spots = (flat: number[]): Spot[] =>
  Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i] / 10, flat[2 * i + 1] / 10]);

export const roomOf = ({ shapes }: Dungeons, [x, y, cells, exits, shape, boxes, portals, statue]: RoomRow): Room => ({
  x, y, cells, exits, shape: shapes[shape], boxes: spots(boxes), portals: spots(portals), statue: spots(statue)[0] ?? null,
});

export interface Params {
  seed: number;
  /** The type of dungeon. */
  type: number;
  floors: number;
  /** The fewest rooms on a floor. */
  rooms: number;
  /** A lake has one floor, with a way down, and its spring in place of the statue. */
  lake: boolean;
  server: number;
  infection: boolean;
}

/** Cells of a floor's map, each way. */
const MAP = 80;
const NOBODY = 255;
const [SMALL, MEDIUM, LARGE] = [0, 1, 2];
const CELLS = [4, 8, 16];
const NO_EXIT = -1;

/** A room while its floor grows. */
interface Foot {
  x: number;
  y: number;
  size: number;
  direc: number;
  live: boolean;
  /** By side, the size of the room to come behind it. */
  behind: number[];
  exits: number;
  next: [number, number][];
}

/** A dungeon as the game makes it from its seed: the same words, the same rooms. */
export function generate(from: Dungeons, params: Params): Floor[] {
  const { type, lake, server, infection } = params;
  let s = params.seed >>> 0;
  const below = (n: number): number => (s = ((Math.imul(s, 109) + 1021) >>> 0) % 0xfffffffe) % n;
  // Infection's first two servers have rooms of their own sizes.
  const early = infection && server < 2;
  let statue = false;

  const size = (): number => {
    const r = below(100);
    return r < 20 ? SMALL : r < (early ? 50 : 40) ? LARGE : MEDIUM;
  };

  const floor = (level: number, target: number): Floor => {
    const last = !lake && level === params.floors - 1;
    const here = new Uint8Array(MAP * MAP);
    const door = new Uint8Array(MAP * MAP);
    let feet: Foot[] = [];

    const paint = (f: Foot, n: number) => {
      for (let y = f.y; y < f.y + CELLS[f.size]; y++) here.fill(n, y * MAP + f.x, y * MAP + f.x + CELLS[f.size]);
    };
    /** The two cells of the door on a side. */
    const doorway = ({ x, y, size }: Foot, side: number): [number, number] => {
      const n = CELLS[size];
      const mid = n / 2 - 1;
      if (side < 2) return [(side ? y + n - 1 : y) * MAP + x + mid, 1];
      return [(y + mid) * MAP + (side === 2 ? x : x + n - 1), MAP];
    };
    const open = (f: Foot, side: number) => {
      const [at, step] = doorway(f, side);
      door[at] = door[at + step] = 1;
    };
    /** Whether the room behind a side has the place it needs. */
    const fits = (f: Foot, side: number): boolean => {
      const n = CELLS[f.size];
      const m = CELLS[f.behind[side]];
      const by = (n - m) / 2;
      const [x, y] = [[f.x + by, f.y - m], [f.x + by, f.y + n], [f.x - m, f.y + by], [f.x + n, f.y + by]][side];
      f.next[side] = [x, y];
      if (x < 0 || y < 0 || x + m > MAP || y + m > MAP) return false;
      for (let j = y; j < y + m; j++) for (let i = x; i < x + m; i++) if (here[j * MAP + i] !== NOBODY) return false;
      return true;
    };

    /** The first room, in the middle, with a way out to the south. */
    const first = (): Foot => {
      below(1000);
      let is = size();
      if (!infection && server >= 2 && is === LARGE && below(100) >= 31) is = MEDIUM;
      const at = MAP / 2 - CELLS[is] / 2;
      const behind = [NO_EXIT, size(), NO_EXIT, NO_EXIT];
      const f: Foot = { x: at, y: at, size: is, direc: SOUTH, live: true, behind, exits: 1, next: [] };
      paint(f, 0);
      open(f, 1);
      return f;
    };

    /** Another, behind a way out of one before, with one to three of its own. */
    const another = (n: number, [x, y]: [number, number], is: number, cameBy: number): Foot => {
      const f: Foot = { x, y, size: is, direc: 0, live: true, behind: [], exits: 0, next: [] };
      paint(f, n);
      do {
        f.exits = Math.max(Math.floor(below(4000) / 1000), 1);
        f.behind = [NO_EXIT, NO_EXIT, NO_EXIT, NO_EXIT];
        for (let left = f.exits; left > 0; ) {
          const side = below(400) >> 2;
          if (side > 3 || f.direc & SIDES[side]) continue;
          f.direc |= SIDES[side];
          f.behind[side] = size();
          left--;
        }
        // The way it was come by is no way out.
        if (f.direc & SIDES[cameBy]) {
          f.behind[cameBy] = NO_EXIT;
          f.direc -= SIDES[cameBy];
          f.exits--;
        }
      } while (!f.exits);
      if (last) f.behind = f.behind.map((b) => (b === NO_EXIT ? b : MEDIUM));
      open(f, cameBy);
      return f;
    };

    const grow = (): boolean => {
      for (let pass = 1; pass <= target * 2; pass++) {
        for (let i = 0; i < feet.length; i++) {
          const f = feet[i];
          if (!f.live) continue;
          for (let side = 0; side < 4; side++) {
            if (f.behind[side] === NO_EXIT || fits(f, side)) continue;
            f.behind[side] = NO_EXIT;
            f.direc -= SIDES[side];
          }
          for (let side = 0; side < 4; side++) {
            if (f.behind[side] === NO_EXIT) continue;
            if (fits(f, side)) {
              open(f, side);
              f.live = false;
              feet.push(another(feet.length, f.next[side], f.behind[side], side ^ 1));
            }
            if (feet.length === target) return true;
          }
        }
      }
      return false;
    };

    // One that does not come to its rooms, or has not two with a single way on, is begun again.
    do {
      here.fill(NOBODY);
      door.fill(0);
      feet = [first()];
    } while (!grow() || feet.filter((f) => f.exits === 1).length < 2);

    /** The sides whose door has another behind it. */
    const met = feet.map((f) =>
      SIDES.reduce((sides, bit, side) => {
        const [at, step] = doorway(f, side);
        const across = at + [-MAP, MAP, -1, 1][side];
        return door[at] && door[across] && door[across + step] ? sides | bit : sides;
      }, 0),
    );
    const ends = met.flatMap((sides, i) => (sides && !(sides & (sides - 1)) ? [i] : []));
    let down = -1;
    while (!last && down < 0 && ends.some(Boolean)) for (const i of ends) if (below(100) >= 91 && i) down = i;

    return feet.map((f, i) => {
      const exits = met[i] | (i ? 0 : UP) | (i === down ? DOWN : 0);
      const room: Room = { x: f.x, y: f.y, cells: CELLS[f.size], exits, shape: [[]], boxes: [], portals: [], statue: null };
      const set = from.rooms[type][f.size === LARGE && !early ? 3 : f.size];
      for (const [ways, models] of set) {
        if (ways !== exits) continue;
        let model = models[below(models.length)];
        // The first medium room at an end has the statue.
        if (!statue && (lake || last) && f.size === MEDIUM && ends.includes(i) && exits <= ANY_SIDE) {
          statue = true;
          model = from.statues[type][exits];
        }
        const [shape, places] = from.models[model];
        room.shape = from.shapes[shape];
        from.places.forEach(([kind, least], place) => {
          for (const spot of spots(places[place])) {
            if (least && below(100) < least) continue;
            if (kind === "box") room.boxes.push(spot);
            else if (kind === "portal") room.portals.push(spot);
            else if (kind === "statue") room.statue = spot;
          }
        });
      }
      return room;
    });
  };

  return Array.from({ length: params.floors }, (_, level) => {
    const n = below(5) + params.rooms;
    return floor(level, n >= 15 ? 12 : n);
  });
}

/** The room behind a side of another, by its number on the floor; -1 for none. */
export function behind(floor: Floor, room: Room, side: number): number {
  if (!(room.exits & side)) return -1;
  const { x, y, cells } = room;
  const mid = cells / 2;
  const [i, j] = side === NORTH ? [x + mid, y - 1] : side === SOUTH ? [x + mid, y + cells] : side === WEST ? [x - 1, y + mid] : [x + cells, y + mid];
  return floor.findIndex((r) => i >= r.x && i < r.x + r.cells && j >= r.y && j < r.y + r.cells);
}

/** The rooms from the way in to where one is going, both with it: the way down, or the statue. Empty where there is no such way. */
export function way(floor: Floor): number[] {
  const from = Math.max(floor.findIndex((r) => r.exits & UP), 0);
  const goal = floor.findIndex((r) => r.exits & DOWN);
  const to = goal < 0 ? floor.findIndex((r) => r.statue) : goal;
  if (to < 0 || !floor.length) return [];
  const before = new Map([[from, -1]]);
  for (const at of before.keys()) {
    if (at === to) break;
    for (const side of SIDES) {
      const next = behind(floor, floor[at], side);
      if (next >= 0 && !before.has(next)) before.set(next, at);
    }
  }
  if (!before.has(to)) return [];
  const rooms = [];
  for (let at = to; at >= 0; at = before.get(at)!) rooms.unshift(at);
  return rooms;
}
