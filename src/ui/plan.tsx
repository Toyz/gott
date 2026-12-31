import { LoomElement, component, css, event, prop, styles } from "@toyz/loom";
import { DOWN, EAST, type Floor, NORTH, type Room, SOUTH, UP, WEST, behind, way } from "../solver";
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
}

const look = css`
  :host { display: block; container-type: inline-size; }
  /* All in one row as far as they go. */
  .floors {
    --cell: clamp(1.5px, min(var(--tall) / var(--high), (100cqw - 1.5rem * var(--count)) / var(--wide)), 3px);
    display: flex; flex-wrap: wrap; align-items: flex-start; gap: 1.1rem 1.5rem;
  }
  button { display: grid; justify-items: start; opacity: 0.68; }
  button:hover, button[aria-pressed="true"], button:focus-visible { opacity: 1; }
  b { font-weight: 400; border-bottom: 2px solid transparent; }
  [aria-pressed="true"] b { border-color: currentColor; }
  button:focus-visible b { border-bottom-style: dotted; border-color: currentColor; }
  small { font-size: 0.9rem; line-height: 1.3; white-space: nowrap; font-variant-numeric: tabular-nums; }
  svg { display: block; overflow: visible; }
  button svg { margin-top: 0.65rem; }
  .room { fill: currentColor; opacity: 0.2; }
  .way { fill: none; stroke: currentColor; stroke-width: 1.5px; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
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

/** Cells of a map. The game's own has its x from right to left, and so have these. */
const MAP = 80;

const square = (x: number, y: number, r: number): string => `M${x - r} ${y - r}h${2 * r}v${2 * r}h${-2 * r}z`;
const circle = (x: number, y: number, r: number): string => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const diamond = (x: number, y: number, r: number): string => `M${x} ${y - r}l${r} ${r}l${-r} ${r}l${-r} ${-r}z`;
const triangle = (x: number, y: number, r: number): string => `M${x - r} ${y - 0.7 * r}h${2 * r}l${-r} ${1.6 * r}z`;

/** The middle of a room on the drawing. */
const middle = ({ x, y, cells }: Room): [number, number] => [MAP - x - cells / 2, y + cells / 2];

/** The rooms of a floor with their doors, one shape. */
function shape(floor: Floor): string {
  const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}z`;
  return floor
    .map((room) => {
      const [x, y] = middle(room);
      const r = room.cells / 2;
      // Of two rooms with a door between them the one draws it that has it to its south or its west.
      const doors = [SOUTH, WEST]
        .filter((side) => behind(floor, room, side) >= 0)
        .map((side) => (side === SOUTH ? rect(x - 1, y + r - 0.4, 2, 0.8) : rect(x + r - 0.4, y - 1, 0.8, 2)));
      return rect(x - r + 0.4, y - r + 0.4, 2 * r - 0.8, 2 * r - 0.8) + doors.join("");
    })
    .join("");
}

/** The way from door to door. */
function line(floor: Floor): string {
  const rooms = way(floor);
  const points = rooms.flatMap((at, i) => {
    const [x, y] = middle(floor[at]);
    const next = rooms[i + 1];
    if (next === undefined) return [[x, y]];
    const side = [NORTH, SOUTH, WEST, EAST].find((s) => behind(floor, floor[at], s) === next)!;
    const r = floor[at].cells / 2;
    const door = side === NORTH ? [x, y - r] : side === SOUTH ? [x, y + r] : side === WEST ? [x + r, y] : [x - r, y];
    return [[x, y], door];
  });
  return points.length ? `M${points.map((p) => p.join(" ")).join("L")}` : "";
}

/** What is in the rooms, each in the middle of its own and side by side. */
function marks(floor: Floor): { solid: string; ring: string } {
  let [solid, ring] = ["", ""];
  for (const room of floor) {
    const all: ("start" | "stairs" | "statue" | "box" | "portal")[] = [
      ...(room.exits & UP ? ["start" as const] : []),
      ...(room.exits & DOWN ? ["stairs" as const] : []),
      ...(room.statue ? ["statue" as const] : []),
      ...Array.from({ length: room.boxes }, () => "box" as const),
      ...Array.from({ length: room.portals }, () => "portal" as const),
    ];
    const wide = Math.ceil(Math.sqrt(all.length));
    const high = Math.ceil(all.length / wide);
    const step = Math.min(3.4, (room.cells - 0.4) / wide);
    const [x, y] = middle(room);
    all.forEach((mark, i) => {
      const [col, row] = [i % wide, Math.floor(i / wide)];
      const of = Math.min(wide, all.length - row * wide);
      const at: [number, number] = [x + (col - (of - 1) / 2) * step, y + (row - (high - 1) / 2) * step];
      if (mark === "start") solid += circle(...at, 1);
      if (mark === "stairs") solid += triangle(...at, 1.7);
      if (mark === "statue") solid += diamond(...at, 2.1);
      if (mark === "box") solid += square(...at, 0.75);
      if (mark === "portal") ring += circle(...at, 0.95);
    });
  }
  return { solid, ring };
}

const box = (floor: Floor): [x: number, y: number, wide: number, high: number] => {
  const x = Math.min(...floor.map((r) => MAP - r.x - r.cells));
  const y = Math.min(...floor.map((r) => r.y));
  return [x, y, Math.max(...floor.map((r) => MAP - r.x)) - x, Math.max(...floor.map((r) => r.y + r.cells)) - y];
};

/** The portals of a field, in rows of four. */
const ROW = 4;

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

  draw({ floor, portals }: Sight) {
    if (!floor) {
      if (!portals) return null;
      const rings = Array.from({ length: portals }, (_, i) => circle((i % ROW) * 4 + 1.5, Math.floor(i / ROW) * 4 + 1.5, 1.1)).join("");
      return this.sheet([0, 0, ROW * 4, Math.ceil(portals / ROW) * 4], <path class="ring" d={rings} />);
    }
    const { solid, ring } = marks(floor);
    return this.sheet(
      box(floor),
      <path class="room" d={shape(floor)} />,
      <path class="way" d={line(floor)} />,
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
    const wide = drawn.reduce((n, b) => n + b[2], 0) + 16;
    const count = this.sights.length;
    // So many floors that they stand in more than one row are drawn smaller.
    const size = `--high: ${high}; --wide: ${wide}; --count: ${count}; --tall: ${count > 7 ? 6 : 9.5}rem`;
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
            <button aria-pressed={String(sight.id === this.at)} onClick={() => this.pick?.(sight.id)}>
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
            {key("Stairs down", <path class="solid" d={triangle(0, 0, 0.95)} />)}
            {key(this.sights[0]?.floor ? "Spring, or statue" : "Statue", <path class="solid" d={diamond(0, 0, 1)} />)}
            {key("Box, or food", <path class="solid" d={square(0, 0, 0.55)} />)}
            {key("Portal", <path class="ring" d={circle(0, 0, 0.7)} />)}
          </p>
        ) : null}
      </>
    );
  }
}
