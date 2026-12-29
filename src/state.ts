import { LocalAdapter, Reactive } from "@toyz/loom/store";
import { Atlas, type Tables, Volume, type Word } from "./solver";

/** The volumes in their order, by the names the address bar has for them. */
export const VOLUMES = [
  { id: "infection", name: "Infection" },
  { id: "mutation", name: "Mutation" },
  { id: "outbreak", name: "Outbreak" },
  { id: "quarantine", name: "Quarantine" },
] as const;
export const NEWEST = "quarantine";
export const called = (id: string): string => VOLUMES.find((v) => v.id === id)?.name ?? id;

const files = import.meta.glob<Tables>("../data/*.json", { import: "default" });
const volumes = new Map<string, Promise<Volume>>();
const atlases = new Map<Volume, Atlas>();

/** A volume by its name; one nobody knows is the newest. */
export function loadVolume(id: string): Promise<Volume> {
  const known = VOLUMES.some((v) => v.id === id) ? id : NEWEST;
  let volume = volumes.get(known);
  if (!volume) {
    volume = files[`../data/${known}.json`]().then((tables) => new Volume(tables));
    volumes.set(known, volume);
  }
  return volume;
}

/** All of a volume's addresses, worked out the first time they are asked for. */
export function atlasOf(volume: Volume): Atlas {
  let atlas = atlases.get(volume);
  if (!atlas) atlases.set(volume, (atlas = new Atlas(volume)));
  return atlas;
}

/** The words a player has crossed out, by volume. Kept in this browser. */
export const crossed = new Reactive<Record<string, number[]>>({}, { key: "gott.crossed", storage: new LocalAdapter() });

/** The words an address may not have: those crossed out, and those the volume never gives. */
export function without(volume: Volume): Set<number> {
  const never = volume.tables.words.filter((w) => w.held === null).map((w) => w.id);
  return new Set([...never, ...(crossed.value[volume.tables.volume] ?? [])]);
}

export function cross(volume: Volume, words: Word[], out: boolean): void {
  const now = new Set(crossed.value[volume.tables.volume] ?? []);
  for (const w of words) out ? now.add(w.id) : now.delete(w.id);
  crossed.set({ ...crossed.value, [volume.tables.volume]: [...now].sort((a, b) => a - b) });
}
