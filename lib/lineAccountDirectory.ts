// One canonical location for each LINE identity, based on its saved role.
export type LineDirectory = "customer" | "employee" | "unassigned";

export function belongsToLineDirectory(role: string | null, directory: LineDirectory): boolean {
  if (directory === "customer") return role === "customer";
  if (directory === "unassigned") return role === null;
  return role !== null && role !== "customer";
}
