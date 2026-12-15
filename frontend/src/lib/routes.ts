import type { Role } from "./types";

/** Where a logged-in user lands after logging in (and from the home page). */
export function homePath(role: Role): string {
  if (role === "admin") return "/admin/catalogs";
  return role === "advisor" ? "/advisor" : "/planner";
}

/** Where a new account goes right after registering: students upload their curriculum first. */
export function afterSignupPath(role: Role): string {
  return role === "advisor" ? "/advisor" : "/upload";
}
