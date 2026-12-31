import { readFileSync } from "node:fs";
import { type Dungeons, type Tables, Volume } from "../src/solver";

export const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));

const dungeons = read<Dungeons>("data/dungeons.json");

/** A volume by its name. */
export const load = (id: string): Volume => new Volume(read<Tables>(`data/${id}.json`), dungeons);
