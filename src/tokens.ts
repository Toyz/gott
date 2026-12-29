/** The page is one colour, the area's element, and one ink on it. In the game's order. */
export const ELEMENTS = [
  { ground: "#d9ab72", ink: "#2a1807" },
  { ground: "#8fc6df", ink: "#05212e" },
  { ground: "#e98a68", ink: "#300d04" },
  { ground: "#a3c78c", ink: "#10230b" },
  { ground: "#e8d267", ink: "#292203" },
  { ground: "#2d2542", ink: "#dcd2f2" },
] as const;

/** Floods the page with an element. */
export function flood(element: number): void {
  const { ground, ink } = ELEMENTS[element] ?? ELEMENTS[0];
  const { style } = document.documentElement;
  style.setProperty("--ground", ground);
  style.setProperty("--ink", ink);
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute("content", ground);
}
