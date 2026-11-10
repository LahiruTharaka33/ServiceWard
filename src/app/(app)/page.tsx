import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { deviceScope, hospitalScope } from "@/lib/permissions";
import { dueState, dueStateWhere, dueDescription, type DueState, DUE_LABEL } from "@/lib/labels";
import { formatDate, today } from "@/lib/dates";
import { Card, DueBadge, EmptyState, PageHeader, StatusText, Table, Td, Th, cn } from "@/components/ui";

export const metadata: Metadata = { title: "Dashboard" };

const STATES: DueState[] = ["overdue", "due-soon", "not-scheduled", "ok", "inactive"];

const tileStyle: Record<DueState, string> = {
  overdue: "border-red-200 bg-red-50 text-red-900",
  "due-soon": "border-amber-200 bg-amber-50 text-amber-900",
  "not-scheduled": "border-violet-200 bg-violet-50 text-violet-900",
  ok: "border-emerald-200 bg-emerald-50 text-emerald-900",
  inactive: "border-slate-200 bg-slate-50 text-slate-700",
};

export default async function DashboardPage() {
  const user = await requireUser();
  const now = today();
  const scope = deviceScope(user);

  const [counts, attention, faulty, hospitals] = await Promise.all([
    Promise.all(STATES.map((s) => db.device.count({ where: { ...scope, ...dueStateWhere(s, now) } }))),
    db.device.findMany({
      where: {
        ...scope,
        OR: [dueStateWhere("overdue", now), dueStateWhere("due-soon", now), dueStateWhere("not-scheduled", now)],
      },
      include: { deviceType: true, department: { include: { hospital: true } } },
      orderBy: [{ nextDueAt: { sort: "asc", nulls: "first" } }],
      take: 15,
    }),
    db.device.findMany({
      where: { ...scope, status: { in: ["FAULTY", "UNDER_MAINTENANCE"] } },
      include: { deviceType: true, department: { include: { hospital: true } } },
      orderBy: { updatedAt: "desc" },
    }),
    db.hospital.findMany({
      where: hospitalScope(user),
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const total = counts.reduce((a, b) => a + b, 0);

  // Per-hospital breakdown (only worth showing when the user sees more than one).
  const perHospital =
    hospitals.length > 1
      ? await Promise.all(
          hospitals.map(async (h) => {
            const where = { department: { hospitalId: h.id } };
            const [all, overdue, dueSoon] = await Promise.all([
              db.device.count({ where }),
              db.device.count({ where: { ...where, ...dueStateWhere("overdue", now) } }),
              db.device.count({ where: { ...where, ...dueStateWhere("due-soon", now) } }),
            ]);
            return { ...h, all, overdue, dueSoon };
          }),
        )
      : [];

  return (
    <>
      <PageHeader
        title={`Hello, ${user.name.replace(/^(dr|mr|mrs|ms|miss|prof)\.?\s+/i, "").split(" ")[0]}`}
        subtitle={
          hospitals.length === 1
            ? `${total} machines at ${hospitals[0].name}`
            : `${total} machines across ${hospitals.length} hospitals`
        }
      />

      {hospitals.length === 0 && (
        <Card className="mb-6">
          <p className="text-sm text-slate-600">
            You are not linked to any hospital yet, so there are no machines to show. Ask an administrator to assign you.
          </p>
        </Card>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {STATES.map((s, i) => (
          <Link
            key={s}
            href={`/devices?due=${s}`}
            className={cn("rounded-xl border p-4 transition-shadow hover:shadow-md", tileStyle[s])}
          >
            <p className="text-3xl font-semibold tabular-nums">{counts[i]}</p>
            <p className="mt-1 text-sm font-medium">{DUE_LABEL[s]}</p>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card title="Needs attention" className="lg:col-span-2" actions={<Link href="/devices?due=overdue" className="text-sm text-teal-700 hover:underline">View all</Link>}>
          {attention.length === 0 ? (
            <EmptyState>All machines are up to date.</EmptyState>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Machine</Th>
                  <Th>Location</Th>
                  <Th>Next service</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {attention.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <Td>
                      <Link href={`/devices/${d.id}`} className="font-medium text-slate-900 hover:text-teal-700">
                        {d.deviceType.name}
                      </Link>
                      <div className="font-mono text-xs text-slate-500">{d.assetTag}</div>
                    </Td>
                    <Td className="text-slate-600">
                      {d.department.name}
                      <div className="text-xs text-slate-500">{d.department.hospital.name}</div>
                    </Td>
                    <Td>
                      {formatDate(d.nextDueAt)}
                      <div className="text-xs text-slate-500">{dueDescription(d.nextDueAt, now)}</div>
                    </Td>
                    <Td>
                      <DueBadge state={dueState(d, now)} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <div className="min-w-0 space-y-6">
          <Card title="Faulty or being repaired">
            {faulty.length === 0 ? (
              <EmptyState>No machines reported faulty.</EmptyState>
            ) : (
              <ul className="-my-2 divide-y divide-slate-100">
                {faulty.map((d) => (
                  <li key={d.id} className="py-2">
                    <Link href={`/devices/${d.id}`} className="font-medium text-slate-900 hover:text-teal-700">
                      {d.deviceType.name} <span className="font-mono text-xs font-normal text-slate-500">{d.assetTag}</span>
                    </Link>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="truncate">
                        {d.department.name}, {d.department.hospital.name}
                      </span>
                      <StatusText status={d.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {perHospital.length > 0 && (
            <Card title="By hospital">
              <ul className="-my-2 divide-y divide-slate-100">
                {perHospital.map((h) => (
                  <li key={h.id} className="py-2">
                    <Link href={`/hospitals/${h.id}`} className="font-medium text-slate-900 hover:text-teal-700">
                      {h.name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {h.all} machines · <span className={h.overdue ? "font-medium text-red-700" : ""}>{h.overdue} overdue</span> ·{" "}
                      <span className={h.dueSoon ? "text-amber-700" : ""}>{h.dueSoon} due soon</span>
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
