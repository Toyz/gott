import { css } from "@toyz/loom";
import type { Item } from "../solver";

/** What every part of the page starts from. */
export const base = css`
  *, *::before, *::after { box-sizing: border-box; }
  button { all: unset; cursor: pointer; }
  a { color: inherit; }
  h1, h2, p, ul, ol, dl, dd { margin: 0; padding: 0; font: inherit; }
  ul, ol { list-style: none; }
  small { font-size: inherit; }
`;

/** A word to click, in the run of the text. */
export const links = css`
  .link { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 0.22em; cursor: pointer; }
  .link:hover, .link:focus-visible { text-decoration-thickness: 3px; outline: 0; }
`;

/** The board: three reels of words and the treasure, and below each what it has to say. */
export const board = css`
  :host {
    --gap: clamp(0.6rem, 3.6vw, 4rem);
    --tick: clamp(0px, 1.8vw, 2rem);
    --side: clamp(1rem, 5vw, 6rem);
    --word: clamp(1.02rem, 2.5vw, 3.1rem);
    box-sizing: border-box; display: grid; grid-template-rows: auto minmax(34rem, 1fr); min-height: 100dvh;
    padding: 2.2rem var(--side) 1.8rem; line-height: 1.45;
  }
  .board { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(0, 1.75fr); grid-template-rows: minmax(0, 1fr) auto auto; column-gap: var(--gap); }
  .board > gott-reel { grid-row: 1; --row: clamp(3rem, 7.4vh, 4.6rem); }
  .board > gott-reel[look="treasure"] { --row: clamp(2.2rem, 5vh, 2.9rem); grid-column: 4; }
  .board > gott-reel[look="area"], .board > gott-reel[look="pool"] { --row: clamp(2.3rem, 5vh, 2.9rem); margin-top: 1.5rem; }
  .board > gott-reel[look="area"] { grid-column: 1 / 4; }
  .board { margin-top: 1.6rem; }
  /* As high as they get, or the reels would jump with the sum. */
  .foot { grid-row: 2; min-height: 7.9rem; padding-top: 1.2rem; }
  .foot.last { grid-row: 2 / 4; grid-column: 4; min-height: 15rem; padding-left: 1.1rem; }
  .foot section { margin-top: 0.8rem; }
  .foot > div { display: flex; align-items: baseline; gap: 0.6rem; }
  .below { grid-row: 3; min-height: 6.4rem; padding-top: 1.1rem; max-width: 66ch; }
  .below.wide { grid-column: 1 / 4; }
  .foot b { flex: none; min-width: 2.7rem; font-weight: 400; font-size: 1.6rem; line-height: 1.35; font-variant-numeric: tabular-nums; }
  .below p + p { margin-top: 0.4rem; }
  .note { font-size: 0.9rem; opacity: 0.8; }
  @media (max-width: 52rem) {
    :host { padding-top: 1.1rem; grid-template-rows: auto auto; }
    .board { margin-top: 0.8rem; grid-template-rows: 13.5rem auto 15.5rem auto auto; }
    .board > gott-reel { --row: 2.7rem; }
    .board > gott-reel[look="treasure"] { grid-row: 3; grid-column: 1 / -1; --row: 2.2rem; }
    .board { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .foot { min-height: 4.2rem; padding-top: 0.4rem; font-size: 0.9rem; line-height: 1.3; }
    .foot > div { display: block; }
    .foot b { display: block; min-width: 2.6rem; font-size: 1.25rem; line-height: 1.2; }
    .foot.last { grid-row: 4; grid-column: 1 / -1; min-height: 0; padding: 0.8rem 0 0; font-size: 1rem; }
    .foot.last > div { display: flex; }
    .below { min-height: 0; padding-top: 0.8rem; }
    .below.wide { grid-row: 5; grid-column: 1 / -1; }
  }
`;

const WEIGHTS = ["light", "medium", "heavy"];

/** What an item is, beside its name. */
export const kindOf = (item: Item): string => (item.weight === null ? item.kind : `${item.kind}, ${WEIGHTS[item.weight - 1]}`);

/** An address of the page with what is to be open on it; what is empty is left out. */
export function to(path: string, query: Record<string, string | number | undefined>): string {
  const set = Object.entries(query).filter(([, v]) => v !== undefined && v !== "");
  const search = new URLSearchParams(set.map(([k, v]) => [k, String(v)] as [string, string])).toString();
  return search ? `${path}?${search}` : path;
}
