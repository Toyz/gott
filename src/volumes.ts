/** The volumes in their order, by the names the address bar has for them. */
export const VOLUMES = [
  { id: "infection", name: "Infection" },
  { id: "mutation", name: "Mutation" },
  { id: "outbreak", name: "Outbreak" },
  { id: "quarantine", name: "Quarantine" },
] as const;
export const NEWEST = "quarantine";
export const called = (id: string): string => VOLUMES.find((v) => v.id === id)?.name ?? id;
