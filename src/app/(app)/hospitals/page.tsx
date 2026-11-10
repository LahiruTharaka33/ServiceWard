import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { hospitalScope, isAdmin } from "@/lib/permissions";
import { dueStateWhere } from "@/lib/labels";
import { today } from "@/lib/dates";
import { createHospital } from "@/app/actions/hospitals";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, EmptyState, Field, Input, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Hospitals" };

export default async function HospitalsPage() {
  const user = await requireUser();
  const now = today();
  const hospitals = await db.hospital.findMany({
    where: hospitalScope(user),
    orderBy: { name: "asc" },
    include: { _count: { select: { departments: true, engineers: true } } },
  });

  const stats = await Promise.all(
    hospitals.map(async (h) => {
      const where = { department: { hospitalId: h.id } };
      const [all, overdue, dueSoon] = await Promise.all([
        db.device.count({ where }),
        db.device.count({ where: { ...where, ...dueStateWhere("overdue", now) } }),
        db.device.count({ where: { ...where, ...dueStateWhere("due-soon", now) } }),
      ]);
      return { all, overdue, dueSoon };
    }),
  );

  return (
    <>
      <PageHeader title="Hospitals" subtitle={`${hospitals.length} hospital${hospitals.length === 1 ? "" : "s"}`} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2 lg:self-start">
          {hospitals.length === 0 && (
            <Card className="sm:col-span-2">
              <EmptyState>No hospitals to show.</EmptyState>
            </Card>
          )}
          {hospitals.map((h, i) => (
            <Link key={h.id} href={`/hospitals/${h.id}`} className="block rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
              <h2 className="font-semibold text-slate-900">{h.name}</h2>
              {h.address && <p className="mt-0.5 text-sm text-slate-500">{h.address}</p>}
              <p className="mt-3 text-sm text-slate-700">
                {stats[i].all} machines · {h._count.departments} departments · {h._count.engineers} engineers
              </p>
              <p className="mt-1 text-sm">
                <span className={stats[i].overdue ? "font-medium text-red-700" : "text-slate-500"}>{stats[i].overdue} overdue</span>
                <span className="text-slate-300"> · </span>
                <span className={stats[i].dueSoon ? "font-medium text-amber-700" : "text-slate-500"}>{stats[i].dueSoon} due soon</span>
              </p>
            </Link>
          ))}
        </div>

        {isAdmin(user) && (
          <Card title="Add hospital" className="lg:self-start">
            <ActionForm action={createHospital}>
              <Field label="Name">
                <Input name="name" required />
              </Field>
              <Field label="Address">
                <Input name="address" />
              </Field>
              <Field label="Phone">
                <Input name="phone" />
              </Field>
              <SubmitButton>Add hospital</SubmitButton>
            </ActionForm>
          </Card>
        )}
      </div>
    </>
  );
}
