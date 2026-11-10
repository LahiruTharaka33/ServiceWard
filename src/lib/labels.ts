import type {
  DeviceStatus,
  MaintenanceOutcome,
  MaintenanceType,
  RiskLevel,
  Role,
} from "@/generated/prisma/enums";
import { DUE_SOON_DAYS, addDays, daysBetween, today } from "./dates";

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Administrator",
  ENGINEER: "Biomedical engineer",
  STAFF: "Doctor / staff",
};

export const STATUS_LABEL: Record<DeviceStatus, string> = {
  OPERATIONAL: "Operational",
  UNDER_MAINTENANCE: "Under maintenance",
  FAULTY: "Faulty",
  OUT_OF_SERVICE: "Out of service",
  DECOMMISSIONED: "Retired",
};

export const TYPE_LABEL: Record<MaintenanceType, string> = {
  PREVENTIVE: "Scheduled service",
  CORRECTIVE: "Repair",
  CALIBRATION: "Calibration",
  SAFETY_TEST: "Electrical safety test",
};

export const OUTCOME_LABEL: Record<MaintenanceOutcome, string> = {
  PASSED: "Passed",
  PASSED_WITH_NOTES: "Passed with notes",
  FAILED: "Failed",
};

export const RISK_LABEL: Record<RiskLevel, string> = {
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
};

/** Colour status shown on every machine: green / yellow / red / grey. */
export type DueState = "ok" | "due-soon" | "overdue" | "not-scheduled" | "inactive";

export const DUE_LABEL: Record<DueState, string> = {
  ok: "Up to date",
  "due-soon": "Due soon",
  overdue: "Overdue",
  "not-scheduled": "Not yet serviced",
  inactive: "Not in use",
};

export function dueState(device: { status: DeviceStatus; nextDueAt: Date | null }, now = today()): DueState {
  if (device.status === "OUT_OF_SERVICE" || device.status === "DECOMMISSIONED") return "inactive";
  if (!device.nextDueAt) return "not-scheduled";
  if (device.nextDueAt < now) return "overdue";
  if (device.nextDueAt <= addDays(now, DUE_SOON_DAYS)) return "due-soon";
  return "ok";
}

export function dueDescription(nextDueAt: Date | null, now = today()): string {
  if (!nextDueAt) return "";
  const days = daysBetween(now, nextDueAt);
  if (days === 0) return "due today";
  if (days > 0) return `in ${days} day${days === 1 ? "" : "s"}`;
  return `${-days} day${days === -1 ? "" : "s"} overdue`;
}

/** Prisma `where` fragments matching each colour state (used for filters and counts). */
export function dueStateWhere(state: DueState, now = today()) {
  const active = { status: { notIn: ["OUT_OF_SERVICE", "DECOMMISSIONED"] as DeviceStatus[] } };
  switch (state) {
    case "inactive":
      return { status: { in: ["OUT_OF_SERVICE", "DECOMMISSIONED"] as DeviceStatus[] } };
    case "not-scheduled":
      return { ...active, nextDueAt: null };
    case "overdue":
      return { ...active, nextDueAt: { lt: now } };
    case "due-soon":
      return { ...active, nextDueAt: { gte: now, lte: addDays(now, DUE_SOON_DAYS) } };
    case "ok":
      return { ...active, nextDueAt: { gt: addDays(now, DUE_SOON_DAYS) } };
  }
}
