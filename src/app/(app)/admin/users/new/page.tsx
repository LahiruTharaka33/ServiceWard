import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { createUser } from "@/app/actions/admin";
import { UserForm } from "@/components/user-form";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Add user" };

export default async function NewUserPage() {
  await requireAdmin();
  const hospitals = await db.hospital.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  return (
    <>
      <PageHeader title="Add user" back={{ href: "/admin/users", label: "All users" }} />
      <Card className="max-w-3xl">
        <UserForm action={createUser} hospitals={hospitals} submitLabel="Add user" />
      </Card>
    </>
  );
}
