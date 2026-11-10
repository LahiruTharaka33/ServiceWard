"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { DeviceStatus, MaintenanceOutcome, MaintenanceType } from "@/generated/prisma/enums";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { canMaintain, isAdmin } from "@/lib/permissions";
import { audit, diff } from "@/lib/audit";
import { recomputeServiceDates } from "@/lib/maintenance";
import { parseDateInput, today } from "@/lib/dates";
import { OUTCOME_LABEL, STATUS_LABEL, TYPE_LABEL } from "@/lib/labels";
import { str, type ActionState } from "@/lib/action-state";

const STATUSES = Object.keys(STATUS_LABEL) as DeviceStatus[];
const TYPES = Object.keys(TYPE_LABEL) as MaintenanceType[];
const OUTCOMES = Object.keys(OUTCOME_LABEL) as MaintenanceOutcome[];

async function loadDeviceForUser(deviceId: string) {
  const user = await requireUser();
  const device = await db.device.findUnique({
    where: { id: deviceId },
    include: { department: true, deviceType: true },
  });
  return { user, device };
}

/** Engineers (assigned to the hospital) and admins record maintenance. Dates are derived, never typed. */
export async function recordMaintenance(deviceId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { user, device } = await loadDeviceForUser(deviceId);
  if (!device || !canMaintain(user, device.department.hospitalId)) {
    return { error: "You are not allowed to record maintenance for this machine." };
  }

  const type = str(formData, "type") as MaintenanceType | null;
  const outcome = str(formData, "outcome") as MaintenanceOutcome | null;
  const statusAfter = str(formData, "statusAfter") as DeviceStatus | null;
  const performedAt = parseDateInput(formData.get("performedAt"));
  const nextDueOverride = parseDateInput(formData.get("nextDueOverride"));
  const findings = str(formData, "findings");

  if (!type || !TYPES.includes(type)) return { error: "Choose the type of work." };
  if (!outcome || !OUTCOMES.includes(outcome)) return { error: "Choose the result." };
  if (!statusAfter || !STATUSES.includes(statusAfter)) return { error: "Choose the machine's condition afterwards." };
  if (!performedAt) return { error: "Enter the date the work was done." };
  if (performedAt > today()) return { error: "The work date cannot be in the future." };
  if (!findings) return { error: "Describe what was done and found." };
  if (nextDueOverride && nextDueOverride <= performedAt) {
    return { error: "A custom next service date must be after the work date." };
  }
  if (nextDueOverride && type !== "PREVENTIVE") {
    return { error: "A custom next service date can only be set on a scheduled service." };
  }

  await db.$transaction(async (tx) => {
    const record = await tx.maintenanceRecord.create({
      data: { deviceId, engineerId: user.id, type, outcome, statusAfter, performedAt, findings, nextDueOverride },
    });
    await tx.device.update({ where: { id: deviceId }, data: { status: statusAfter } });
    const updated = await recomputeServiceDates(tx, deviceId);
    await audit(tx, {
      userId: user.id,
      action: "maintenance.record",
      entityType: "Device",
      entityId: deviceId,
      summary: `Recorded ${TYPE_LABEL[type].toLowerCase()} (${OUTCOME_LABEL[outcome].toLowerCase()}) on ${device.assetTag}`,
      details: {
        recordId: record.id,
        status: { from: device.status, to: statusAfter },
        lastServicedAt: { from: dateOnly(device.lastServicedAt), to: dateOnly(updated.lastServicedAt) },
        nextDueAt: { from: dateOnly(device.nextDueAt), to: dateOnly(updated.nextDueAt) },
      },
    });
  });

  revalidatePath(`/devices/${deviceId}`);
  return { ok: "Maintenance recorded. Service dates have been updated." };
}

function dateOnly(d: Date | null) {
  return d ? d.toISOString().slice(0, 10) : null;
}

type DeviceInput = {
  assetTag: string;
  departmentId: string;
  deviceTypeId: string;
  manufacturer: string | null;
  model: string | null;
  serialNumber: string | null;
  installDate: Date | null;
  warrantyExpiry: Date | null;
  serviceIntervalDays: number;
  status: DeviceStatus;
  notes: string | null;
};

async function parseDeviceForm(formData: FormData): Promise<{ data?: DeviceInput; error?: string }> {
  const assetTag = str(formData, "assetTag")?.toUpperCase();
  const departmentId = str(formData, "departmentId");
  const deviceTypeId = str(formData, "deviceTypeId");
  const status = (str(formData, "status") ?? "OPERATIONAL") as DeviceStatus;
  const intervalRaw = str(formData, "serviceIntervalDays");

  if (!assetTag) return { error: "Enter an asset tag." };
  if (!departmentId) return { error: "Choose a department." };
  if (!deviceTypeId) return { error: "Choose a machine type." };
  if (!STATUSES.includes(status)) return { error: "Choose a valid condition." };

  const type = await db.deviceType.findUnique({ where: { id: deviceTypeId } });
  if (!type) return { error: "Choose a machine type." };
  const serviceIntervalDays = intervalRaw ? Number(intervalRaw) : type.defaultIntervalDays;
  if (!Number.isInteger(serviceIntervalDays) || serviceIntervalDays < 7 || serviceIntervalDays > 1825) {
    return { error: "Service interval must be a whole number of days between 7 and 1825." };
  }
  if (!(await db.department.findUnique({ where: { id: departmentId } }))) return { error: "Choose a department." };

  return {
    data: {
      assetTag,
      departmentId,
      deviceTypeId,
      status,
      serviceIntervalDays,
      manufacturer: str(formData, "manufacturer"),
      model: str(formData, "model"),
      serialNumber: str(formData, "serialNumber"),
      installDate: parseDateInput(formData.get("installDate")),
      warrantyExpiry: parseDateInput(formData.get("warrantyExpiry")),
      notes: str(formData, "notes"),
    },
  };
}

export async function createDevice(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (!isAdmin(user)) return { error: "Only administrators can add machines." };
  const { data, error } = await parseDeviceForm(formData);
  if (!data) return { error };

  let id: string;
  try {
    id = await db.$transaction(async (tx) => {
      const device = await tx.device.create({ data });
      await audit(tx, {
        userId: user.id,
        action: "device.create",
        entityType: "Device",
        entityId: device.id,
        summary: `Added machine ${device.assetTag}`,
      });
      return device.id;
    });
  } catch (e) {
    if (isUniqueError(e)) return { error: `Asset tag ${data.assetTag} is already in use.` };
    throw e;
  }
  redirect(`/devices/${id}`);
}

export async function updateDevice(deviceId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (!isAdmin(user)) return { error: "Only administrators can edit machine details." };
  const before = await db.device.findUnique({ where: { id: deviceId } });
  if (!before) return { error: "Machine not found." };
  const { data, error } = await parseDeviceForm(formData);
  if (!data) return { error };

  const changes = diff(before, data);
  if (Object.keys(changes).length === 0) return { ok: "No changes to save." };

  try {
    await db.$transaction(async (tx) => {
      await tx.device.update({ where: { id: deviceId }, data });
      // A new service interval changes the next due date.
      if (changes.serviceIntervalDays) await recomputeServiceDates(tx, deviceId);
      await audit(tx, {
        userId: user.id,
        action: "device.update",
        entityType: "Device",
        entityId: deviceId,
        summary: `Edited machine ${data.assetTag} (${Object.keys(changes).join(", ")})`,
        details: changes as Prisma.InputJsonValue,
      });
    });
  } catch (e) {
    if (isUniqueError(e)) return { error: `Asset tag ${data.assetTag} is already in use.` };
    throw e;
  }
  redirect(`/devices/${deviceId}`);
}

/** Engineers and admins can change a machine's condition (e.g. mark it faulty) without a full record. */
export async function updateDeviceStatus(deviceId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { user, device } = await loadDeviceForUser(deviceId);
  if (!device || !canMaintain(user, device.department.hospitalId)) {
    return { error: "You are not allowed to change this machine." };
  }
  const status = str(formData, "status") as DeviceStatus | null;
  const reason = str(formData, "reason");
  if (!status || !STATUSES.includes(status)) return { error: "Choose a condition." };
  if (status === device.status) return { ok: "Condition unchanged." };
  if (!reason) return { error: "Give a short reason for the change." };

  await db.$transaction(async (tx) => {
    await tx.device.update({ where: { id: deviceId }, data: { status } });
    await audit(tx, {
      userId: user.id,
      action: "device.status",
      entityType: "Device",
      entityId: deviceId,
      summary: `Changed ${device.assetTag} from ${STATUS_LABEL[device.status]} to ${STATUS_LABEL[status]}: ${reason}`,
      details: { status: { from: device.status, to: status }, reason },
    });
  });
  revalidatePath(`/devices/${deviceId}`);
  return { ok: `Condition changed to ${STATUS_LABEL[status]}.` };
}

function isUniqueError(e: unknown) {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}
