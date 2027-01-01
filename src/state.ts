import { LocalAdapter, Reactive } from "@toyz/loom/store";
import { Atlas, type Dungeons, type Tables, Volume, type Word } from "./solver";
import { Names } from "./ui/names";
import { NEWEST, VOLUMES } from "./volumes";

export * from "./volumes";

const files = import.meta.glob<Tables>(["../data/*.json", "!../data/dungeons.json"], { import: "default" });
const dungeons = import("../data/dungeons.json").then((file) => file.default as unknown as Dungeons);
const volumes = new Map<string, Promise<Volume>>();
const atlases = new Map<Volume, Atlas>();

/** A volume by its name; one nobody knows is the newest. */
export function loadVolume(id: string): Promise<Volume> {
  const known = VOLUMES.some((v) => v.id === id) ? id : NEWEST;
  let volume = volumes.get(known);
  if (!volume) {
    volume = Promise.all([files[`../data/${known}.json`](), dungeons]).then(([tables, from]) => new Volume(tables, from));
    volumes.set(known, volume);
  }
  return volume;
}

/** All four games, in their order. */
export const loadGames = (): Promise<Volume[]> => Promise.all(VOLUMES.map((v) => loadVolume(v.id)));

let names: Names | null = null;

/** The names of all there is in the four games. */
export const namesOf = (games: Volume[]): Names => (names ??= new Names(games.map((v) => v.tables)));

/** All of a volume's addresses, worked out the first time they are asked for. */
export function atlasOf(volume: Volume): Atlas {
  let atlas = atlases.get(volume);
  if (!atlas) atlases.set(volume, (atlas = new Atlas(volume)));
  return atlas;
}

/** The words a player has crossed out, by volume, or `any` for all of them at once. Kept in this browser. */
export const crossed = new Reactive<Record<string, number[]>>({}, { key: "gott.crossed", storage: new LocalAdapter() });

/** The words an address of a volume may not have: those crossed out for `of`, and those the volume never gives. */
export function without(volume: Volume, of: string): Set<number> {
  const never = volume.tables.words.filter((w) => w.held === null).map((w) => w.id);
  return new Set([...never, ...(crossed.value[of] ?? [])]);
}

export function cross(of: string, words: Word[], out: boolean): void {
  const now = new Set(crossed.value[of] ?? []);
  for (const w of words) out ? now.add(w.id) : now.delete(w.id);
  crossed.set({ ...crossed.value, [of]: [...now].sort((a, b) => a - b) });
}
