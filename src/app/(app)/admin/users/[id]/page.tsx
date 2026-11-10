import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { updateUser } from "@/app/actions/admin";
import { UserForm } from "@/components/user-form";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Edit user" };

export default async function EditUserPage({ params }: PageProps<"/admin/users/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const [user, hospitals, activity] = await Promise.all([
    db.user.findUnique({ where: { id }, include: { assignments: true } }),
    db.hospital.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.auditLog.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 15 }),
  ]);
  if (!user) notFound();

  return (
    <>
      <PageHeader title={user.name} subtitle={user.email} back={{ href: "/admin/users", label: "All users" }} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <UserForm
            action={updateUser.bind(null, user.id)}
            hospitals={hospitals}
            user={{ ...user, assignedHospitalIds: user.assignments.map((a) => a.hospitalId) }}
            submitLabel="Save user"
          />
        </Card>
        <Card title="Recent activity" className="lg:self-start">
          {activity.length === 0 ? (
            <EmptyState>No activity yet.</EmptyState>
          ) : (
            <ul className="-my-2 divide-y divide-slate-100">
              {activity.map((a) => (
                <li key={a.id} className="py-2 text-sm">
                  <p className="text-slate-800">{a.summary}</p>
                  <p className="text-xs text-slate-500">{formatDateTime(a.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
