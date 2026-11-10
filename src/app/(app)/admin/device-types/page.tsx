import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { RISK_LABEL } from "@/lib/labels";
import { applyTypeIntervalToDevices, saveDeviceType } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Field, Input, PageHeader, Select } from "@/components/ui";

export const metadata: Metadata = { title: "Machine types" };

export default async function DeviceTypesPage() {
  await requireAdmin();
  const types = await db.deviceType.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { devices: true } } } });

  return (
    <>
      <PageHeader title="Machine types" subtitle="Default service intervals and risk levels. New machines start with their type's interval." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-3 lg:col-span-2">
          {types.map((t) => (
            <Card key={t.id}>
              <ActionForm action={saveDeviceType.bind(null, t.id)} className="space-y-3">
                <TypeFields type={t} />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-500">{t._count.devices} machines of this type</span>
                  <SubmitButton variant="secondary">Save</SubmitButton>
                </div>
              </ActionForm>
              {t._count.devices > 0 && (
                <ActionForm action={applyTypeIntervalToDevices.bind(null, t.id)} className="mt-3 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">Changed the interval? Apply it to all existing {t.name} machines and recalculate their next due dates.</span>
                    <SubmitButton variant="secondary" pendingText="Applying…">
                      Apply to {t._count.devices} machines
                    </SubmitButton>
                  </div>
                </ActionForm>
              )}
            </Card>
          ))}
        </div>
        <Card title="Add machine type" className="lg:self-start">
          <ActionForm action={saveDeviceType.bind(null, null)} resetOnSuccess>
            <TypeFields />
            <SubmitButton>Add type</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}

function TypeFields({ type }: { type?: { name: string; category: string | null; riskLevel: keyof typeof RISK_LABEL; defaultIntervalDays: number } }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Name">
        <Input name="name" defaultValue={type?.name} required />
      </Field>
      <Field label="Category">
        <Input name="category" defaultValue={type?.category ?? ""} placeholder="e.g. Imaging" />
      </Field>
      <Field label="Risk level">
        <Select name="riskLevel" defaultValue={type?.riskLevel ?? "MEDIUM"}>
          {Object.entries(RISK_LABEL).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Service every (days)">
        <Input name="defaultIntervalDays" type="number" min={7} max={1825} defaultValue={type?.defaultIntervalDays ?? 180} required />
      </Field>
    </div>
  );
}
