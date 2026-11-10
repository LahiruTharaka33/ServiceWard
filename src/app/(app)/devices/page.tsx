import Link from "next/link";
import type { Metadata } from "next";
import type { Prisma } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { deviceScope, hospitalScope, isAdmin } from "@/lib/permissions";
import { DUE_LABEL, dueDescription, dueState, dueStateWhere, type DueState } from "@/lib/labels";
import { formatDate, today } from "@/lib/dates";
import { ButtonLink, Card, DueBadge, EmptyState, Input, PageHeader, Select, StatusText, Table, Td, Th, buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Machines" };

const DUE_STATES = Object.keys(DUE_LABEL) as DueState[];

export default async function DevicesPage({ searchParams }: PageProps<"/devices">) {
  const user = await requireUser();
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const q = one("q").trim();
  const hospital = one("hospital");
  const type = one("type");
  const due = DUE_STATES.includes(one("due") as DueState) ? (one("due") as DueState) : "";
  const now = today();

  const where: Prisma.DeviceWhereInput = {
    AND: [
      deviceScope(user),
      hospital ? { department: { hospitalId: hospital } } : {},
      type ? { deviceTypeId: type } : {},
      due ? dueStateWhere(due, now) : {},
      q
        ? {
            OR: [
              { assetTag: { contains: q, mode: "insensitive" } },
              { serialNumber: { contains: q, mode: "insensitive" } },
              { manufacturer: { contains: q, mode: "insensitive" } },
              { model: { contains: q, mode: "insensitive" } },
              { deviceType: { name: { contains: q, mode: "insensitive" } } },
              { department: { name: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {},
    ],
  };

  const [devices, hospitals, types] = await Promise.all([
    db.device.findMany({
      where,
      include: { deviceType: true, department: { include: { hospital: true } } },
      orderBy: [{ department: { hospital: { name: "asc" } } }, { department: { name: "asc" } }, { assetTag: "asc" }],
    }),
    db.hospital.findMany({ where: hospitalScope(user), orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.deviceType.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  const filtered = Boolean(q || hospital || type || due);

  return (
    <>
      <PageHeader
        title="Machines"
        subtitle={`${devices.length} ${filtered ? "matching" : "in total"}`}
        actions={isAdmin(user) && <ButtonLink href="/devices/new">Add machine</ButtonLink>}
      />

      <form className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto_auto]">
        <Input name="q" defaultValue={q} placeholder="Search tag, model, serial, department…" aria-label="Search" />
        {hospitals.length > 1 && (
          <Select name="hospital" defaultValue={hospital} aria-label="Hospital">
            <option value="">All hospitals</option>
            {hospitals.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </Select>
        )}
        <Select name="type" defaultValue={type} aria-label="Machine type">
          <option value="">All types</option>
          {types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
        <Select name="due" defaultValue={due} aria-label="Service status">
          <option value="">Any service status</option>
          {DUE_STATES.map((s) => (
            <option key={s} value={s}>
              {DUE_LABEL[s]}
            </option>
          ))}
        </Select>
        <div className="flex gap-2">
          <button className={buttonClass("secondary")}>Filter</button>
          {filtered && (
            <Link href="/devices" className={buttonClass("ghost")}>
              Clear
            </Link>
          )}
        </div>
      </form>

      <Card>
        {devices.length === 0 ? (
          <EmptyState>No machines match these filters.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Machine</Th>
                <Th>Location</Th>
                <Th>Condition</Th>
                <Th>Last service</Th>
                <Th>Next service</Th>
                <Th>Service status</Th>
              </tr>
            </thead>
            <tbody>
              {devices.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50">
                  <Td>
                    <Link href={`/devices/${d.id}`} className="font-medium text-slate-900 hover:text-teal-700">
                      {d.deviceType.name}
                    </Link>
                    <div className="text-xs text-slate-500">
                      <span className="font-mono">{d.assetTag}</span> · {d.manufacturer} {d.model}
                    </div>
                  </Td>
                  <Td className="text-slate-600">
                    {d.department.name}
                    <div className="text-xs text-slate-500">{d.department.hospital.name}</div>
                  </Td>
                  <Td>
                    <StatusText status={d.status} />
                  </Td>
                  <Td className="whitespace-nowrap">{formatDate(d.lastServicedAt)}</Td>
                  <Td className="whitespace-nowrap">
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
    </>
  );
}
