import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "./db";
import { readSessionUserId } from "./session";
import type { Role } from "@/generated/prisma/enums";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  jobTitle: string | null;
  hospitalId: string | null;
  /** Hospitals an engineer is assigned to (empty for other roles). */
  assignedHospitalIds: string[];
};

/**
 * Loads the logged-in user from the database on every request, so that
 * deactivating a user or changing an engineer's hospitals takes effect at once.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const userId = await readSessionUserId();
  if (!userId) return null;
  const user = await db.user.findUnique({
    where: { id: userId },
    include: { assignments: { select: { hospitalId: true } } },
  });
  if (!user || !user.active) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    jobTitle: user.jobTitle,
    hospitalId: user.hospitalId,
    assignedHospitalIds: user.role === "ENGINEER" ? user.assignments.map((a) => a.hospitalId) : [],
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/");
  return user;
}
