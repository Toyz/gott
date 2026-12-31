import { LoomElement, component, css, event, prop, styles } from "@toyz/loom";
import { DOWN, type Floor, type Room, SOUTH, type Spot, UP, WEST, behind, way } from "../solver";
import { base } from "./shared";

/** One place to look at: the field, a lake, or a floor. */
export interface Sight {
  /** 0 for the field, or the floor. */
  id: number;
  name: string;
  /** A line or two of it. */
  says: string[];
  /** Its rooms; none for a field. */
  floor: Floor | null;
  /** A field's portals. Where they stand is not told. */
  portals: number;
  /** Whether there is anything to list of it. */
  open: boolean;
}

const look = css`
  :host { display: block; container-type: inline-size; }
  /* All in one row as far as they go. */
  .floors {
    --cell: clamp(1.3px, min(var(--tall) / var(--high), (100cqw - 1.5rem * var(--count)) / var(--wide)), 4px);
    display: flex; flex-wrap: wrap; align-items: flex-start; gap: 1.1rem 1.5rem;
  }
  button { display: grid; justify-items: start; opacity: 0.68; }
  button:hover, button[aria-pressed="true"], button:focus-visible { opacity: 1; }
  button[aria-disabled="true"]:not([aria-pressed="true"]) { opacity: 0.68; }
  button[aria-disabled="true"] { cursor: default; }
  b { font-weight: 400; border-bottom: 2px solid transparent; }
  [aria-pressed="true"] b { border-color: currentColor; }
  button:focus-visible b { border-bottom-style: dotted; border-color: currentColor; }
  small { font-size: 0.9rem; line-height: 1.3; white-space: nowrap; font-variant-numeric: tabular-nums; }
  svg { display: block; overflow: visible; }
  button svg { margin-top: 0.65rem; }
  .room { fill: currentColor; opacity: 0.24; }
  .way { opacity: 0.48; }
  .door { fill: currentColor; opacity: 0.12; }
  .solid { fill: currentColor; }
  .ring { fill: var(--ground); stroke: currentColor; stroke-width: 1.3px; vector-effect: non-scaling-stroke; }
  .key { display: flex; flex-wrap: wrap; gap: 0.1rem 1.3rem; margin-top: 0.7rem; font-size: 0.9rem; opacity: 0.8; }
  .key span { display: inline-flex; align-items: center; gap: 0.4rem; }
  .key svg { width: 0.8rem; height: 0.8rem; }
  @media (max-width: 52rem) {
    /* A strip to push along, out to both edges. */
    .floors {
      --cell: clamp(1.5px, 7.5rem / var(--high), 2.6px);
      flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin: 0 calc(-1 * var(--side)); padding: 0 var(--side); scroll-padding: 0 var(--side);
    }
    .floors button { flex: none; }
    .key { gap: 0.1rem 1rem; }
  }
`;

/** Cells of a map, and squares of a cell. The game's own map has its x from right to left, and so have these. */
const MAP = 80;
const SQUARES = 2.5;

const square = (x: number, y: number, r: number): string => `M${x - r} ${y - r}h${2 * r}v${2 * r}h${-2 * r}z`;
const circle = (x: number, y: number, r: number): string => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const diamond = (x: number, y: number, r: number): string => `M${x} ${y - r}l${r} ${r}l${-r} ${r}l${-r} ${-r}z`;
/** Stairs, with the point the way they go. */
const stairs = (x: number, y: number, r: number, way: typeof UP | typeof DOWN): string =>
  `M${x - r} ${y + (way === UP ? 0.7 : -0.7) * r}h${2 * r}l${-r} ${(way === UP ? -1.6 : 1.6) * r}z`;

/** The first corner of a room on the drawing, and how wide and deep it is. */
const corner = ({ x, y, cells }: Room): [x: number, y: number, side: number] => [(MAP - x - cells) * SQUARES, y * SQUARES, cells * SQUARES];

/** The ground of rooms, as the game's own map has it. */
const ground = (rooms: Room[]): string =>
  rooms
    .flatMap((room) => {
      const [x, y] = corner(room);
      return room.shape[0].map(([left, top, ...runs]) => `M${x + left} ${y + top}${runs.map((n, i) => (i % 2 ? "v" : "h") + n).join("")}z`);
    })
    .join("");

/** The doors, two squares each way. Of two rooms the one tells it that has it to its south or its west. */
const doors = (floor: Floor): string =>
  floor
    .flatMap((room) => {
      const [x, y, side] = corner(room);
      const at = (way: number): [number, number] => (way === SOUTH ? [x + side / 2, y + side] : [x + side, y + side / 2]);
      return [SOUTH, WEST].filter((way) => behind(floor, room, way) >= 0).map((way) => square(...at(way), 1));
    })
    .join("");

/** What is in the rooms, each where it stands. Into the first of an area's floors one comes from outside, into the others by the stairs. */
function marks(floor: Floor, first: boolean): { solid: string; ring: string } {
  let [solid, ring] = ["", ""];
  for (const room of floor) {
    const [x, y, side] = corner(room);
    const at = ([left, top]: Spot): Spot => [x + left, y + top];
    const [, middle] = room.shape;
    const steps = at(middle ? [middle[0] / 10, middle[1] / 10] : [side / 2, side / 2]);
    for (const spot of room.boxes) solid += square(...at(spot), 1.5);
    for (const spot of room.portals) ring += circle(...at(spot), 1.9);
    if (room.statue) solid += diamond(...at(room.statue), 3.6);
    if (room.exits & UP) solid += first ? circle(...steps, 2.1) : stairs(...steps, 3, UP);
    if (room.exits & DOWN) solid += stairs(...steps, 3, DOWN);
  }
  return { solid, ring };
}

/** Room for a mark at the edge. */
const EDGE = 3;
const box = (floor: Floor): [x: number, y: number, wide: number, high: number] => {
  const all = floor.map(corner);
  const [x, y] = [Math.min(...all.map((r) => r[0])), Math.min(...all.map((r) => r[1]))];
  const [right, foot] = [Math.max(...all.map((r) => r[0] + r[2])), Math.max(...all.map((r) => r[1] + r[2]))];
  return [x - EDGE, y - EDGE, right - x + 2 * EDGE, foot - y + 2 * EDGE];
};

/** The portals of a field, in rows of four, and how far apart. */
const ROW = 4;
const STEP = 8;

/** The field and the floors of an area side by side, each drawn from above as the game's own map has it. */
@component("gott-plan")
@styles(base, look)
export class GottPlan extends LoomElement {
  @prop accessor sights: Sight[] = [];
  /** The one that is looked at. */
  @prop accessor at = 0;
  @event<(id: number) => void>() accessor pick: ((id: number) => void) | null = null;

  /** Pushes the strip to the one that is looked at, where not all of them are in sight. */
  reach() {
    const strip = this.shadowRoot?.querySelector<HTMLElement>(".floors");
    const one = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!strip || !one || strip.scrollWidth <= strip.clientWidth) return;
    const [all, own] = [strip.getBoundingClientRect(), one.getBoundingClientRect()];
    if (own.left < all.left || own.right > all.right) strip.scrollLeft += own.left - all.left - (all.width - own.width) / 2;
  }

  draw({ id, floor, portals }: Sight) {
    if (!floor) {
      if (!portals) return null;
      const rings = Array.from({ length: portals }, (_, i) => circle((i % ROW) * STEP + 3, Math.floor(i / ROW) * STEP + 3, 2)).join("");
      return this.sheet([0, 0, ROW * STEP, Math.ceil(portals / ROW) * STEP], <path class="ring" d={rings} />);
    }
    const { solid, ring } = marks(floor, id === this.sights.find((sight) => sight.floor)?.id);
    const path = way(floor);
    const on = (yes: boolean) => ground(floor.filter((_, i) => path.includes(i) === yes));
    return this.sheet(
      box(floor),
      <path class="room" d={on(false)} />,
      <path class="room way" d={on(true)} />,
      <path class="door" d={doors(floor)} />,
      <path class="ring" d={ring} />,
      <path class="solid" d={solid} />,
    );
  }

  sheet([x, y, wide, high]: [number, number, number, number], ...drawn: Node[]) {
    return (
      <svg aria-hidden="true" viewBox={`${x} ${y} ${wide} ${high}`} style={`width: calc(${wide} * var(--cell)); height: calc(${high} * var(--cell))`}>
        {drawn}
      </svg>
    );
  }

  update() {
    const drawn = this.sights.flatMap(({ floor }) => (floor ? [box(floor)] : []));
    const high = Math.max(...drawn.map((b) => b[3]), 1);
    const wide = drawn.reduce((n, b) => n + b[2], 0) + ROW * STEP;
    const count = this.sights.length;
    // A lake has a spring where the last floor has its statue; some of the story's areas have neither.
    const has = (sights: Sight[]) => sights.some(({ floor }) => floor?.some((room) => room.statue));
    const [spring, statue] = [has(this.sights.slice(0, 1)), has(this.sights.slice(1))];
    const stands = spring && statue ? "Spring, or statue" : spring ? "Spring" : statue ? "Statue" : null;
    // So many floors that they stand in more than one row are drawn smaller.
    const size = `--high: ${high}; --wide: ${wide}; --count: ${count}; --tall: ${count > 7 ? 6 : count > 4 ? 9.5 : 12}rem`;
    requestAnimationFrame(() => this.reach());
    const key = (says: string, shape: Node) => (
      <span>
        <svg viewBox="-1 -1 2 2" aria-hidden="true">
          {shape}
        </svg>
        {says}
      </span>
    );
    return (
      <>
        <div class="floors" role="group" aria-label="Where in the area" style={size}>
          {this.sights.map((sight) => (
            <button aria-pressed={String(sight.id === this.at)} aria-disabled={String(!sight.open)} onClick={() => this.pick?.(sight.id)}>
              <b>{sight.name}</b>
              {sight.says.map((line) => (
                <small>{line}</small>
              ))}
              {this.draw(sight)}
            </button>
          ))}
        </div>
        {drawn.length ? (
          <p class="key">
            {key("Way in", <path class="solid" d={circle(0, 0, 0.55)} />)}
            {drawn.length > 1
              ? [key("Stairs up", <path class="solid" d={stairs(0, 0, 0.95, UP)} />), key("Stairs down", <path class="solid" d={stairs(0, 0, 0.95, DOWN)} />)]
              : null}
            {stands ? key(stands, <path class="solid" d={diamond(0, 0, 1)} />) : null}
            {key("Box, or food", <path class="solid" d={square(0, 0, 0.55)} />)}
            {key("Portal", <path class="ring" d={circle(0, 0, 0.7)} />)}
          </p>
        ) : null}
      </>
    );
  }
}
