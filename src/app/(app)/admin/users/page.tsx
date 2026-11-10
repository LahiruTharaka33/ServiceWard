import Link from "next/link";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_LABEL } from "@/lib/labels";
import { ButtonLink, Card, PageHeader, Table, Td, Th, cn } from "@/components/ui";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  await requireAdmin();
  const users = await db.user.findMany({
    orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }],
    include: { hospital: { select: { name: true } }, assignments: { include: { hospital: { select: { name: true } } } } },
  });

  return (
    <>
      <PageHeader title="Users" subtitle="Who can sign in, and what they can see and change" actions={<ButtonLink href="/admin/users/new">Add user</ButtonLink>} />
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Role</Th>
              <Th>Hospitals</Th>
              <Th>Account</Th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={cn("hover:bg-slate-50", !u.active && "text-slate-400")}>
                <Td>
                  <Link href={`/admin/users/${u.id}`} className="font-medium hover:text-teal-700">
                    {u.name}
                  </Link>
                  <div className="text-xs text-slate-500">{u.email}</div>
                </Td>
                <Td>
                  {ROLE_LABEL[u.role]}
                  {u.jobTitle && <div className="text-xs text-slate-500">{u.jobTitle}</div>}
                </Td>
                <Td className="text-slate-600">
                  {u.role === "ADMIN"
                    ? "All"
                    : u.role === "ENGINEER"
                      ? u.assignments.map((a) => a.hospital.name).join(", ") || <span className="text-amber-700">None assigned</span>
                      : u.hospital?.name}
                </Td>
                <Td>{u.active ? "Active" : "Deactivated"}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
