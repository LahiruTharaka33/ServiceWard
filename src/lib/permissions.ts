import "server-only";
import type { CurrentUser } from "./auth";

/**
 * The single source of truth for "who may see / change what".
 *
 *  - ADMIN    sees and changes everything.
 *  - ENGINEER sees the hospitals they are assigned to, and records maintenance there.
 *  - STAFF    (doctors, nurses, ...) see their own hospital only, read-only.
 */

/** `null` means "all hospitals". */
export function visibleHospitalIds(user: CurrentUser): string[] | null {
  if (user.role === "ADMIN") return null;
  if (user.role === "ENGINEER") return user.assignedHospitalIds;
  return user.hospitalId ? [user.hospitalId] : [];
}

/** Prisma `where` fragment for hospitals the user may view. */
export function hospitalScope(user: CurrentUser) {
  const ids = visibleHospitalIds(user);
  return ids === null ? {} : { id: { in: ids } };
}

/** Prisma `where` fragment for devices the user may view. */
export function deviceScope(user: CurrentUser) {
  const ids = visibleHospitalIds(user);
  return ids === null ? {} : { department: { hospitalId: { in: ids } } };
}

export function canViewHospital(user: CurrentUser, hospitalId: string) {
  const ids = visibleHospitalIds(user);
  return ids === null || ids.includes(hospitalId);
}

/** Record maintenance and change a device's condition. */
export function canMaintain(user: CurrentUser, hospitalId: string) {
  if (user.role === "ADMIN") return true;
  return user.role === "ENGINEER" && user.assignedHospitalIds.includes(hospitalId);
}

export function isAdmin(user: CurrentUser) {
  return user.role === "ADMIN";
}
