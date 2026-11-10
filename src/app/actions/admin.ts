"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import type { RiskLevel, Role } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { isAdmin } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { recomputeServiceDates } from "@/lib/maintenance";
import { ROLE_LABEL, RISK_LABEL } from "@/lib/labels";
import { str, type ActionState } from "@/lib/action-state";

const ROLES = Object.keys(ROLE_LABEL) as Role[];
const RISKS = Object.keys(RISK_LABEL) as RiskLevel[];
const MIN_PASSWORD = 10;

async function admin() {
  const user = await requireUser();
  return isAdmin(user) ? user : null;
}

type UserInput = {
  name: string;
  email: string;
  role: Role;
  jobTitle: string | null;
  hospitalId: string | null;
  assignedHospitalIds: string[];
  active: boolean;
};

function parseUserForm(formData: FormData): { data?: UserInput; error?: string } {
  const name = str(formData, "name");
  const email = str(formData, "email")?.toLowerCase();
  const role = str(formData, "role") as Role | null;
  if (!name) return { error: "Enter the person's name." };
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid email address." };
  if (!role || !ROLES.includes(role)) return { error: "Choose a role." };

  const hospitalId = role === "STAFF" ? str(formData, "hospitalId") : null;
  if (role === "STAFF" && !hospitalId) return { error: "Doctors and staff must belong to a hospital." };
  const assignedHospitalIds = role === "ENGINEER" ? formData.getAll("assignedHospitalIds").filter((v): v is string => typeof v === "string") : [];

  return {
    data: { name, email, role, jobTitle: str(formData, "jobTitle"), hospitalId, assignedHospitalIds, active: formData.get("active") !== "off" },
  };
}

function checkPassword(pw: string | null) {
  if (!pw) return null;
  if (pw.length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters.`;
  return null;
}

export async function createUser(_: ActionState, formData: FormData): Promise<ActionState> {
  const me = await admin();
  if (!me) return { error: "Only administrators can add users." };
  const { data, error } = parseUserForm(formData);
  if (!data) return { error };
  const password = (formData.get("password") as string | null) || null;
  if (!password) return { error: "Set a starting password." };
  const pwError = checkPassword(password);
  if (pwError) return { error: pwError };

  let id: string;
  try {
    id = await db.$transaction(async (tx) => {
      const { assignedHospitalIds, ...rest } = data;
      const user = await tx.user.create({
        data: {
          ...rest,
          passwordHash: await bcrypt.hash(password, 10),
          assignments: { create: assignedHospitalIds.map((hospitalId) => ({ hospitalId })) },
        },
      });
      await audit(tx, {
        userId: me.id,
        action: "user.create",
        entityType: "User",
        entityId: user.id,
        summary: `Added ${ROLE_LABEL[data.role].toLowerCase()} ${data.name}`,
        details: { role: data.role, hospitalId: data.hospitalId, assignedHospitalIds },
      });
      return user.id;
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { error: `${data.email} already has an account.` };
    throw e;
  }
  redirect(`/admin/users/${id}`);
}

export async function updateUser(userId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const me = await admin();
  if (!me) return { error: "Only administrators can edit users." };
  const before = await db.user.findUnique({ where: { id: userId }, include: { assignments: true } });
  if (!before) return { error: "User not found." };
  const { data, error } = parseUserForm(formData);
  if (!data) return { error };
  if (userId === me.id && (data.role !== "ADMIN" || !data.active)) {
    return { error: "You cannot remove your own administrator access or deactivate yourself." };
  }
  const password = (formData.get("password") as string | null) || null;
  const pwError = checkPassword(password);
  if (pwError) return { error: pwError };

  const prevAssigned = before.assignments.map((a) => a.hospitalId).sort();
  const nextAssigned = [...data.assignedHospitalIds].sort();

  try {
    await db.$transaction(async (tx) => {
      const { assignedHospitalIds, ...rest } = data;
      await tx.user.update({
        where: { id: userId },
        data: { ...rest, ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}) },
      });
      await tx.engineerAssignment.deleteMany({ where: { engineerId: userId, hospitalId: { notIn: assignedHospitalIds } } });
      for (const hospitalId of assignedHospitalIds) {
        await tx.engineerAssignment.upsert({
          where: { engineerId_hospitalId: { engineerId: userId, hospitalId } },
          create: { engineerId: userId, hospitalId },
          update: {},
        });
      }
      const changed: string[] = [];
      if (before.name !== data.name) changed.push("name");
      if (before.email !== data.email) changed.push("email");
      if (before.role !== data.role) changed.push(`role ${before.role} → ${data.role}`);
      if (before.jobTitle !== data.jobTitle) changed.push("job title");
      if (before.hospitalId !== data.hospitalId) changed.push("hospital");
      if (prevAssigned.join() !== nextAssigned.join()) changed.push("assigned hospitals");
      if (before.active !== data.active) changed.push(data.active ? "reactivated" : "deactivated");
      if (password) changed.push("password reset");
      if (changed.length) {
        await audit(tx, {
          userId: me.id,
          action: "user.update",
          entityType: "User",
          entityId: userId,
          summary: `Edited user ${data.name}: ${changed.join(", ")}`,
          details: { assignedHospitalIds: { from: prevAssigned, to: nextAssigned } },
        });
      }
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { error: `${data.email} already has an account.` };
    throw e;
  }
  revalidatePath(`/admin/users/${userId}`);
  return { ok: "User saved." };
}

export async function saveDeviceType(typeId: string | null, _: ActionState, formData: FormData): Promise<ActionState> {
  const me = await admin();
  if (!me) return { error: "Only administrators can manage machine types." };
  const name = str(formData, "name");
  const riskLevel = (str(formData, "riskLevel") ?? "MEDIUM") as RiskLevel;
  const defaultIntervalDays = Number(str(formData, "defaultIntervalDays"));
  if (!name) return { error: "Enter a name." };
  if (!RISKS.includes(riskLevel)) return { error: "Choose a risk level." };
  if (!Number.isInteger(defaultIntervalDays) || defaultIntervalDays < 7 || defaultIntervalDays > 1825) {
    return { error: "Default interval must be a whole number of days between 7 and 1825." };
  }
  const data = { name, category: str(formData, "category"), riskLevel, defaultIntervalDays };

  try {
    await db.$transaction(async (tx) => {
      const t = typeId ? await tx.deviceType.update({ where: { id: typeId }, data }) : await tx.deviceType.create({ data });
      await audit(tx, {
        userId: me.id,
        action: typeId ? "deviceType.update" : "deviceType.create",
        entityType: "DeviceType",
        entityId: t.id,
        summary: `${typeId ? "Edited" : "Added"} machine type ${name} (every ${defaultIntervalDays} days)`,
      });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { error: `A machine type called "${name}" already exists.` };
    throw e;
  }
  revalidatePath("/admin/device-types");
  return { ok: typeId ? "Machine type saved." : `Machine type ${name} added.` };
}

/** Applies a type's default interval to all of its machines and recalculates their next due dates. */
export async function applyTypeIntervalToDevices(typeId: string): Promise<ActionState> {
  const me = await admin();
  if (!me) return { error: "Only administrators can do this." };
  const type = await db.deviceType.findUnique({ where: { id: typeId }, include: { devices: { select: { id: true } } } });
  if (!type) return { error: "Machine type not found." };

  await db.$transaction(async (tx) => {
    await tx.device.updateMany({ where: { deviceTypeId: typeId }, data: { serviceIntervalDays: type.defaultIntervalDays } });
    for (const d of type.devices) await recomputeServiceDates(tx, d.id);
    await audit(tx, {
      userId: me.id,
      action: "deviceType.applyInterval",
      entityType: "DeviceType",
      entityId: typeId,
      summary: `Set all ${type.devices.length} ${type.name} machines to a ${type.defaultIntervalDays}-day interval`,
    });
  });
  revalidatePath("/admin/device-types");
  return { ok: `Updated ${type.devices.length} machines.` };
}
