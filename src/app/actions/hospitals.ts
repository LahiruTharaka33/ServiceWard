"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { isAdmin } from "@/lib/permissions";
import { audit, diff } from "@/lib/audit";
import { str, type ActionState } from "@/lib/action-state";

async function admin() {
  const user = await requireUser();
  return isAdmin(user) ? user : null;
}

export async function createHospital(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await admin();
  if (!user) return { error: "Only administrators can add hospitals." };
  const name = str(formData, "name");
  if (!name) return { error: "Enter the hospital's name." };

  let id: string;
  try {
    id = await db.$transaction(async (tx) => {
      const h = await tx.hospital.create({ data: { name, address: str(formData, "address"), phone: str(formData, "phone") } });
      await audit(tx, { userId: user.id, action: "hospital.create", entityType: "Hospital", entityId: h.id, summary: `Added hospital ${name}` });
      return h.id;
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { error: `A hospital named "${name}" already exists.` };
    throw e;
  }
  redirect(`/hospitals/${id}`);
}

export async function updateHospital(hospitalId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const user = await admin();
  if (!user) return { error: "Only administrators can edit hospitals." };
  const before = await db.hospital.findUnique({ where: { id: hospitalId } });
  if (!before) return { error: "Hospital not found." };
  const data = { name: str(formData, "name") ?? "", address: str(formData, "address"), phone: str(formData, "phone") };
  if (!data.name) return { error: "Enter the hospital's name." };
  const changes = diff(before, data);
  if (!Object.keys(changes).length) return { ok: "No changes to save." };

  try {
    await db.$transaction(async (tx) => {
      await tx.hospital.update({ where: { id: hospitalId }, data });
      await audit(tx, {
        userId: user.id,
        action: "hospital.update",
        entityType: "Hospital",
        entityId: hospitalId,
        summary: `Edited hospital ${data.name}`,
        details: changes as Prisma.InputJsonValue,
      });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { error: `A hospital named "${data.name}" already exists.` };
    throw e;
  }
  revalidatePath(`/hospitals/${hospitalId}`);
  return { ok: "Hospital details saved." };
}

export async function createDepartment(hospitalId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const user = await admin();
  if (!user) return { error: "Only administrators can add departments." };
  const name = str(formData, "name");
  if (!name) return { error: "Enter the department's name." };
  const hospital = await db.hospital.findUnique({ where: { id: hospitalId } });
  if (!hospital) return { error: "Hospital not found." };

  try {
    await db.$transaction(async (tx) => {
      const d = await tx.department.create({ data: { hospitalId, name, location: str(formData, "location") } });
      await audit(tx, {
        userId: user.id,
        action: "department.create",
        entityType: "Department",
        entityId: d.id,
        summary: `Added department ${name} at ${hospital.name}`,
      });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { error: `${hospital.name} already has a department called "${name}".` };
    throw e;
  }
  revalidatePath(`/hospitals/${hospitalId}`);
  return { ok: `Department ${name} added.` };
}
