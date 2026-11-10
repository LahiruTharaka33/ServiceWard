import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { addDays } from "./dates";

type Tx = Prisma.TransactionClient;

/**
 * Recalculates a device's "last serviced" and "next due" dates from its
 * maintenance history. These dates are never typed in by hand.
 *
 *  - Last serviced = date of the most recent *scheduled service* (PREVENTIVE).
 *    Repairs, calibrations and safety tests are kept in the history but do not
 *    reset the service clock.
 *  - Next due     = that service's manual override date if the engineer set one,
 *                   otherwise last serviced + the device's service interval.
 */
export async function recomputeServiceDates(tx: Tx, deviceId: string) {
  const device = await tx.device.findUniqueOrThrow({
    where: { id: deviceId },
    select: { serviceIntervalDays: true },
  });
  const latest = await tx.maintenanceRecord.findFirst({
    where: { deviceId, type: "PREVENTIVE" },
    orderBy: [{ performedAt: "desc" }, { createdAt: "desc" }],
    select: { performedAt: true, nextDueOverride: true },
  });

  const lastServicedAt = latest?.performedAt ?? null;
  const nextDueAt = latest
    ? latest.nextDueOverride ?? addDays(latest.performedAt, device.serviceIntervalDays)
    : null;

  return tx.device.update({
    where: { id: deviceId },
    data: { lastServicedAt, nextDueAt },
  });
}
