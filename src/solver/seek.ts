import type { Volume } from "./area";
import type { Word } from "./types";

/** A text as it is looked for: small letters and figures, one space between its words. */
export const plain = (text: string): string =>
  text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** How well a text answers what was typed: 0 begins with it, 1 a word of it does, 2 has it; -1 does not. */
export function answers(text: string, typed: string): number {
  const all = ` ${plain(text)}`;
  const at = [all.startsWith(` ${typed}`), all.includes(` ${typed}`), all.includes(typed)];
  return at.indexOf(true);
}

/** The words with it in them, the best answers first. */
export function wordsWith(words: Word[], typed: string): Word[] {
  return words
    .map((word) => ({ word, rank: answers(word.text, typed) }))
    .filter(({ rank }) => rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.word.text.localeCompare(b.word.text))
    .map(({ word }) => word);
}

/** What was typed, understood. */
export interface Heard {
  /** The server in front of an address, by its sign or its name. */
  server: number | null;
  /** The words it can mean in each of an address's three places, the likeliest first. */
  slots: Word[][];
  /** The one it means in each, if it says so. */
  meant: (Word | undefined)[];
}

/**
 * Hears a part of a word, or an address the way players write one down, whole or as far as it goes:
 * "land", "Bursting Passed Over Aq", "Λ Bursting Passed Over Aqua Field".
 */
export function hear(volume: Volume, slots: Word[][], typed: string): Heard {
  const heard = (text: string, server: number | null): Heard | null => {
    const having = slots.map((words) => wordsWith(words, text));
    const best = wordsWith(having.flat(), text)[0];
    if (best) return { server, slots: having, meant: having.map((words) => (words[0] === best ? best : undefined)) };
    const ways = read(text.split(" "), slots);
    if (!ways.length) return null;
    // "Fort" is Fort before it is the beginning of Fort Walls.
    const whole = (way: (Word | undefined)[]) => way.flatMap((w) => (w ? [plain(w.text)] : [])).join(" ") === text;
    ways.sort((a, b) => Number(whole(b)) - Number(whole(a)));
    const can = slots.map((_, slot) => [...new Set(ways.flatMap((way) => way[slot] ?? []))]);
    return { server, slots: can, meant: ways[0] };
  };
  const all = heard(typed, null);
  if (all) return all;
  for (const { id, name, symbol } of volume.tables.servers) {
    for (const front of [plain(symbol), plain(name)]) {
      const rest = typed.startsWith(`${front} `) && heard(typed.slice(front.length + 1), id);
      if (rest) return rest;
    }
  }
  return { server: null, slots: slots.map(() => []), meant: [] };
}

/** Every way to read the parts as words of the places in their order. A place can be left out, and the last word can be begun only. */
function read(parts: string[], slots: Word[][], slot = 0): (Word | undefined)[][] {
  if (!parts.length) return [slots.slice(slot).map(() => undefined)];
  if (slot === slots.length) return [];
  const ways = slots[slot].flatMap((word) => {
    const own = plain(word.text).split(" ");
    const fits = own.every((part, i) => {
      if (i >= parts.length) return true;
      return i === parts.length - 1 ? part.startsWith(parts[i]) : part === parts[i];
    });
    return fits ? read(parts.slice(own.length), slots, slot + 1).map((way) => [word, ...way]) : [];
  });
  return [...ways, ...read(parts, slots, slot + 1).map((way) => [undefined, ...way])];
}
