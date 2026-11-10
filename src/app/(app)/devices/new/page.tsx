import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { createDevice } from "@/app/actions/devices";
import { DeviceForm } from "@/components/device-form";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Add machine" };

export default async function NewDevicePage() {
  await requireAdmin();
  const [hospitals, types] = await Promise.all([
    db.hospital.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, departments: { select: { id: true, name: true }, orderBy: { name: "asc" } } },
    }),
    db.deviceType.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, defaultIntervalDays: true } }),
  ]);

  return (
    <>
      <PageHeader title="Add machine" back={{ href: "/devices", label: "All machines" }} />
      <Card className="max-w-3xl">
        <DeviceForm action={createDevice} hospitals={hospitals} types={types} submitLabel="Add machine" />
      </Card>
    </>
  );
}
