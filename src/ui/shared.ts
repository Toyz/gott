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
  /* A comma goes to no line of its own. */
  .kept { white-space: nowrap; }
  .link:hover, .link:focus-visible { text-decoration-thickness: 3px; outline: 0; }
`;

/** One of several, chosen by its name. */
export const choices = css`
  .choose { display: flex; flex-wrap: wrap; gap: 0.1rem 0.95rem; }
  .choose button { opacity: 0.68; border-bottom: 2px solid transparent; }
  .choose button:hover { opacity: 1; }
  .choose button[aria-pressed="true"] { opacity: 1; border-color: currentColor; }
  .choose button:focus-visible { opacity: 1; border-bottom-style: dotted; border-color: currentColor; }
`;

/** The board: a line to search on, three columns of keywords and one of treasure, and below each what it has to say. */
export const board = css`
  :host {
    --gap: clamp(0.6rem, 3.6vw, 4rem);
    --tick: clamp(0px, 1.8vw, 2rem);
    --side: clamp(1rem, 5vw, 6rem);
    --word: clamp(1.02rem, 2.5vw, 3.1rem);
    box-sizing: border-box; display: grid; grid-template-rows: auto minmax(38rem, 1fr); min-height: 100dvh;
    padding: 2.2rem var(--side) 1.8rem; line-height: 1.45;
  }
  .board {
    display: grid; column-gap: var(--gap); margin-top: 1.5rem;
    grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(0, 1.75fr); grid-template-rows: auto clamp(19rem, 44vh, 34rem) auto auto auto;
  }
  .lead { font-variant-numeric: tabular-nums; }
  .three { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); column-gap: var(--gap); }
  gott-field.keywords { grid-row: 1; grid-column: 1 / 3; }
  .shown { grid-row: 1; grid-column: 4; align-self: center; padding-left: 1.1rem; }
  .board > gott-reel { grid-row: 2; --row: clamp(3rem, 7.4vh, 4.6rem); }
  .board > gott-reel[look="match"] { margin-top: 0.8rem; }
  .board > gott-reel[look="treasure"] { --row: clamp(2.2rem, 5vh, 2.9rem); grid-column: 4; }
  /* With no treasure to list, the answer is read on the one line with the three words. */
  .board > .none { position: relative; grid-row: 2; grid-column: 4; align-self: center; font-size: var(--word); line-height: 1; }
  .board > .none::before {
    content: ""; position: absolute; right: 100%; top: 50%; width: var(--tick); height: 2px; margin: -1px 0.5vw 0 0; background: currentColor;
  }
  .bare > gott-reel[look="treasure"] { visibility: hidden; }
  .bare .term { grid-column: 1 / -1; }
  .foot { grid-row: 3; padding-top: 1rem; }
  /* The sum: a number, why, and the keyword it is from. */
  .terms { grid-row: 3; grid-column: 1 / 4; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); column-gap: 1rem; padding-top: 1rem; min-height: 7.4rem; }
  .term { display: grid; font-variant-numeric: tabular-nums; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: auto auto 1fr; column-gap: 0.6rem; }
  .term > :nth-child(n + 3) { grid-column: 2; }
  .term > :first-child:empty { display: none; }
  .term > :first-child:empty ~ :nth-child(n + 2) { grid-column: 1 / 3; }
  .term i, .term b { font-style: normal; font-weight: 400; font-size: 2.1rem; line-height: 1.3; }
  .term small { opacity: 0.75; }
  .foot.last { grid-column: 4; grid-row: 3 / 6; padding-left: 1.1rem; }
  .foot.last p { margin-top: 0.7rem; }
  .foot.last .term > * { margin-top: 0; }
  gott-plan { grid-row: 4; grid-column: 1 / 4; padding-top: 0.4rem; }
  /* As high for a small dungeon as for most, so that what is below stays where it is. */
  gott-plan.drawn { min-height: 15rem; }
  .below { grid-row: 5; grid-column: 1 / 4; padding-top: 1.2rem; }
  .facts { display: grid; grid-template-columns: 5.4rem minmax(0, 1fr); gap: 0.25rem 0; font-variant-numeric: tabular-nums; }
  .facts dt { opacity: 0.75; }
  .note { max-width: 66ch; margin-top: 0.9rem; font-size: 0.9rem; opacity: 0.8; }
  .board > .nothing { grid-row: 2; grid-column: 1 / 4; }
  .nothing { align-self: center; font-size: 1.3rem; max-width: 34ch; }
  @media (max-width: 52rem) {
    :host { padding-top: 1.1rem; grid-template-rows: auto auto; }
    .board { margin-top: 0.8rem; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-template-rows: auto 13.5rem auto auto auto auto 15.5rem auto auto; }
    gott-field.keywords { grid-column: 1 / -1; }
    .board > gott-reel { --row: 2.7rem; }
    .shown { grid-row: 3; grid-column: 1 / -1; padding: 0.6rem 0 0; }
    gott-plan, gott-plan.drawn { grid-row: 4; grid-column: 1 / -1; min-height: 0; padding-top: 1rem; }
    .board > gott-reel[look="treasure"] { grid-row: 7; grid-column: 1 / -1; margin-top: 0.6rem; --row: 2.2rem; }
    .foot { font-size: 0.9rem; line-height: 1.3; }
    /* As one adds up on paper. */
    .terms { grid-row: 5; grid-column: 1 / -1; display: block; min-height: 0; padding-top: 0.8rem; }
    .term, .foot.last .term { grid-template-columns: 1.1rem 2.9rem minmax(0, 1fr) auto; grid-template-rows: auto; column-gap: 0.7rem; align-items: baseline; }
    .term > :first-child:empty { display: block; }
    .term > :nth-child(n), .term > :first-child:empty ~ :nth-child(n + 2) { grid-column: auto; }
    .term b { text-align: right; }
    .term i, .term b { font-size: 1.45rem; line-height: 1.4; }
    .foot.last { display: contents; font-size: 1rem; }
    .foot.last .term { grid-row: 6; grid-column: 1 / -1; margin-top: 0.3rem; border-top: 2px solid; padding-top: 0.3rem; }
    .foot.last .term > small { grid-area: 2 / 3 / auto / -1; }
    .foot.last section { grid-row: 8; grid-column: 1 / -1; }
    .board.bare { grid-template-rows: auto 13.5rem; }
    .board.bare > gott-reel[look="treasure"] { display: none; }
    .board > .none { grid-row: 6; grid-column: 1 / -1; margin-top: 0.3rem; border-top: 2px solid; padding-top: 0.7rem; font-size: 1.45rem; }
    .board > .none::before { content: none; }
    .below { grid-row: 9; grid-column: 1 / -1; padding-top: 1.1rem; }
    .facts { grid-template-columns: 5rem minmax(0, 1fr); }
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
