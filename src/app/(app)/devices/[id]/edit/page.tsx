import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { updateDevice } from "@/app/actions/devices";
import { DeviceForm } from "@/components/device-form";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Edit machine" };

export default async function EditDevicePage({ params }: PageProps<"/devices/[id]/edit">) {
  await requireAdmin();
  const { id } = await params;
  const [device, hospitals, types] = await Promise.all([
    db.device.findUnique({ where: { id } }),
    db.hospital.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, departments: { select: { id: true, name: true }, orderBy: { name: "asc" } } },
    }),
    db.deviceType.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, defaultIntervalDays: true } }),
  ]);
  if (!device) notFound();

  return (
    <>
      <PageHeader title={`Edit ${device.assetTag}`} back={{ href: `/devices/${device.id}`, label: "Back to machine" }} />
      <Card className="max-w-3xl">
        <DeviceForm action={updateDevice.bind(null, device.id)} device={device} hospitals={hospitals} types={types} submitLabel="Save changes" />
      </Card>
    </>
  );
}
