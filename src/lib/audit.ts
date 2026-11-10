import "server-only";
import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

/** Appends an entry to the change log. Call inside the same transaction as the change. */
export function audit(
  tx: Tx,
  entry: {
    userId: string;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    details?: Prisma.InputJsonValue;
  },
) {
  return tx.auditLog.create({ data: entry });
}

/** Returns only the fields whose values changed, as { field: { from, to } }. */
export function diff<T extends Record<string, unknown>>(before: T, after: Partial<T>) {
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of Object.keys(after) as (keyof T & string)[]) {
    const a = normalise(before[key]);
    const b = normalise(after[key]);
    if (a !== b) changes[key] = { from: a, to: b };
  }
  return changes;
}

function normalise(v: unknown) {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (v === undefined || v === "") return null;
  return v as string | number | boolean | null;
}
