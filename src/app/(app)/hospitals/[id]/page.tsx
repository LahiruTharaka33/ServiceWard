import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { canViewHospital, isAdmin } from "@/lib/permissions";
import { dueState, type DueState } from "@/lib/labels";
import { formatDate, today } from "@/lib/dates";
import { createDepartment, updateHospital } from "@/app/actions/hospitals";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ButtonLink, Card, DueBadge, EmptyState, Field, Input, PageHeader, StatusText, Table, Td, Th } from "@/components/ui";

export async function generateMetadata({ params }: PageProps<"/hospitals/[id]">): Promise<Metadata> {
  const user = await requireUser();
  const { id } = await params;
  if (!canViewHospital(user, id)) return { title: "Not found" };
  const h = await db.hospital.findUnique({ where: { id }, select: { name: true } });
  return { title: h?.name ?? "Not found" };
}

export default async function HospitalPage({ params }: PageProps<"/hospitals/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  if (!canViewHospital(user, id)) notFound();

  const hospital = await db.hospital.findUnique({
    where: { id },
    include: {
      departments: {
        orderBy: { name: "asc" },
        include: { devices: { include: { deviceType: true }, orderBy: { assetTag: "asc" } } },
      },
      engineers: { include: { engineer: { select: { id: true, name: true, active: true } } } },
    },
  });
  if (!hospital) notFound();

  const now = today();
  const admin = isAdmin(user);
  const engineers = hospital.engineers.filter((e) => e.engineer.active).map((e) => e.engineer);

  return (
    <>
      <PageHeader
        back={{ href: "/hospitals", label: "All hospitals" }}
        title={hospital.name}
        subtitle={[hospital.address, hospital.phone].filter(Boolean).join(" · ") || undefined}
        actions={<ButtonLink href={`/devices?hospital=${hospital.id}`} variant="secondary">All machines here</ButtonLink>}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          {hospital.departments.length === 0 && (
            <Card>
              <EmptyState>No departments yet.</EmptyState>
            </Card>
          )}
          {hospital.departments.map((dept) => {
            const counts = dept.devices.reduce<Partial<Record<DueState, number>>>((acc, d) => {
              const s = dueState(d, now);
              acc[s] = (acc[s] ?? 0) + 1;
              return acc;
            }, {});
            return (
              <Card
                key={dept.id}
                title={
                  <span>
                    {dept.name}
                    {dept.location && <span className="ml-2 text-sm font-normal text-slate-500">{dept.location}</span>}
                  </span>
                }
                actions={
                  <span className="text-xs text-slate-500">
                    {dept.devices.length} machines
                    {counts.overdue ? <span className="font-medium text-red-700"> · {counts.overdue} overdue</span> : null}
                  </span>
                }
              >
                {dept.devices.length === 0 ? (
                  <EmptyState>No machines in this department.</EmptyState>
                ) : (
                  <Table>
                    <thead>
                      <tr>
                        <Th>Machine</Th>
                        <Th>Condition</Th>
                        <Th>Next service</Th>
                        <Th>Service status</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {dept.devices.map((d) => (
                        <tr key={d.id} className="hover:bg-slate-50">
                          <Td>
                            <Link href={`/devices/${d.id}`} className="font-medium text-slate-900 hover:text-teal-700">
                              {d.deviceType.name}
                            </Link>
                            <div className="font-mono text-xs text-slate-500">{d.assetTag}</div>
                          </Td>
                          <Td>
                            <StatusText status={d.status} />
                          </Td>
                          <Td className="whitespace-nowrap">{formatDate(d.nextDueAt)}</Td>
                          <Td>
                            <DueBadge state={dueState(d, now)} />
                          </Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card>
            );
          })}
        </div>

        <div className="min-w-0 space-y-6">
          <Card title="Assigned engineers">
            {engineers.length === 0 ? (
              <p className="text-sm text-slate-500">No engineers assigned. Nobody can record maintenance here yet.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {engineers.map((e) => (
                  <li key={e.id}>{admin ? <Link href={`/admin/users/${e.id}`} className="hover:text-teal-700">{e.name}</Link> : e.name}</li>
                ))}
              </ul>
            )}
            {admin && <p className="mt-3 text-xs text-slate-500">Assign engineers from the Users page.</p>}
          </Card>

          {admin && (
            <>
              <Card title="Add department">
                <ActionForm action={createDepartment.bind(null, hospital.id)} resetOnSuccess>
                  <Field label="Name">
                    <Input name="name" required placeholder="e.g. Neonatal ICU" />
                  </Field>
                  <Field label="Location (optional)">
                    <Input name="location" placeholder="e.g. Level 4, East wing" />
                  </Field>
                  <SubmitButton>Add department</SubmitButton>
                </ActionForm>
              </Card>
              <Card title="Hospital details">
                <ActionForm action={updateHospital.bind(null, hospital.id)}>
                  <Field label="Name">
                    <Input name="name" defaultValue={hospital.name} required />
                  </Field>
                  <Field label="Address">
                    <Input name="address" defaultValue={hospital.address ?? ""} />
                  </Field>
                  <Field label="Phone">
                    <Input name="phone" defaultValue={hospital.phone ?? ""} />
                  </Field>
                  <SubmitButton variant="secondary">Save</SubmitButton>
                </ActionForm>
              </Card>
            </>
          )}
        </div>
      </div>
    </>
  );
}
