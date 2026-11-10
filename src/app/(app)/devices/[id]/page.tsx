import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { canMaintain, canViewHospital, isAdmin } from "@/lib/permissions";
import { OUTCOME_LABEL, RISK_LABEL, STATUS_LABEL, TYPE_LABEL, dueDescription, dueState } from "@/lib/labels";
import { formatDate, formatDateTime, toDateInput, today } from "@/lib/dates";
import { recordMaintenance, updateDeviceStatus } from "@/app/actions/devices";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ButtonLink, Card, DefinitionList, DueBadge, EmptyState, Field, Input, PageHeader, Select, StatusText, Textarea, cn } from "@/components/ui";

export async function generateMetadata({ params }: PageProps<"/devices/[id]">): Promise<Metadata> {
  const user = await requireUser();
  const { id } = await params;
  const d = await db.device.findUnique({ where: { id }, select: { assetTag: true, department: { select: { hospitalId: true } } } });
  // Don't reveal machines the user may not see, not even in the tab title.
  return { title: d && canViewHospital(user, d.department.hospitalId) ? d.assetTag : "Not found" };
}

export default async function DevicePage({ params }: PageProps<"/devices/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const device = await db.device.findUnique({
    where: { id },
    include: {
      deviceType: true,
      department: { include: { hospital: true } },
      maintenanceRecords: {
        include: { engineer: { select: { name: true } } },
        orderBy: [{ performedAt: "desc" }, { createdAt: "desc" }],
      },
    },
  });
  // Machines in hospitals the user cannot see look the same as missing ones.
  if (!device || !canViewHospital(user, device.department.hospitalId)) notFound();

  const now = today();
  const state = dueState(device, now);
  const mayMaintain = canMaintain(user, device.department.hospitalId);
  const changes = await db.auditLog.findMany({
    where: { entityType: "Device", entityId: device.id },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  return (
    <>
      <PageHeader
        back={{ href: "/devices", label: "All machines" }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {device.deviceType.name}
            <DueBadge state={state} />
          </span>
        }
        subtitle={
          <>
            <span className="font-mono">{device.assetTag}</span> · {device.department.name}, {device.department.hospital.name}
          </>
        }
        actions={isAdmin(user) && <ButtonLink href={`/devices/${device.id}/edit`} variant="secondary">Edit details</ButtonLink>}
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Stat label="Last serviced" value={formatDate(device.lastServicedAt)} />
        <Stat
          label="Next service due"
          value={formatDate(device.nextDueAt)}
          note={dueDescription(device.nextDueAt, now)}
          tone={state === "overdue" ? "red" : state === "due-soon" ? "amber" : undefined}
        />
        <Stat label="Condition" value={<StatusText status={device.status} />} note={`Serviced every ${device.serviceIntervalDays} days`} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Card title="Machine details">
            <DefinitionList
              items={[
                ["Manufacturer", device.manufacturer],
                ["Model", device.model],
                ["Serial number", device.serialNumber && <span className="font-mono">{device.serialNumber}</span>],
                ["Category", device.deviceType.category],
                ["Risk level", RISK_LABEL[device.deviceType.riskLevel]],
                ["Department", `${device.department.name}${device.department.location ? ` (${device.department.location})` : ""}`],
                ["Installed", formatDate(device.installDate)],
                ["Warranty ends", formatDate(device.warrantyExpiry)],
              ]}
            />
            {device.notes && <p className="mt-4 whitespace-pre-line border-t border-slate-100 pt-4 text-sm text-slate-700">{device.notes}</p>}
          </Card>

          <Card title={`Maintenance history (${device.maintenanceRecords.length})`}>
            {device.maintenanceRecords.length === 0 ? (
              <EmptyState>No maintenance has been recorded yet.</EmptyState>
            ) : (
              <ol className="-my-1 space-y-4">
                {device.maintenanceRecords.map((r) => (
                  <li key={r.id} className="relative border-l-2 border-slate-200 pl-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-medium text-slate-900">
                        {TYPE_LABEL[r.type]}{" "}
                        <span
                          className={cn(
                            "ml-1 text-xs font-medium",
                            r.outcome === "FAILED" ? "text-red-700" : r.outcome === "PASSED_WITH_NOTES" ? "text-amber-700" : "text-emerald-700",
                          )}
                        >
                          {OUTCOME_LABEL[r.outcome]}
                        </span>
                      </p>
                      <p className="text-sm text-slate-500">{formatDate(r.performedAt)}</p>
                    </div>
                    <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{r.findings}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      By {r.engineer.name} · condition afterwards: {STATUS_LABEL[r.statusAfter]}
                      {r.nextDueOverride && ` · next service set to ${formatDate(r.nextDueOverride)}`}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          {mayMaintain ? (
            <>
              <Card title="Record maintenance">
                <ActionForm action={recordMaintenance.bind(null, device.id)} resetOnSuccess>
                  <Field label="Type of work">
                    <Select name="type" defaultValue="PREVENTIVE" required>
                      {Object.entries(TYPE_LABEL).map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Date done">
                    <Input name="performedAt" type="date" defaultValue={toDateInput(now)} max={toDateInput(now)} required />
                  </Field>
                  <Field label="Result">
                    <Select name="outcome" defaultValue="PASSED" required>
                      {Object.entries(OUTCOME_LABEL).map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="What was done and found">
                    <Textarea name="findings" required placeholder="e.g. Annual PM per manufacturer checklist. Replaced O2 sensor." />
                  </Field>
                  <Field label="Condition afterwards">
                    <Select name="statusAfter" defaultValue="OPERATIONAL" required>
                      {Object.entries(STATUS_LABEL).map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Custom next service date (optional)" hint={`Leave empty to use the ${device.serviceIntervalDays}-day interval. Scheduled services only.`}>
                    <Input name="nextDueOverride" type="date" />
                  </Field>
                  <SubmitButton>Save record</SubmitButton>
                </ActionForm>
              </Card>

              <Card title="Change condition">
                <ActionForm action={updateDeviceStatus.bind(null, device.id)}>
                  <Field label="Condition">
                    <Select name="status" defaultValue={device.status}>
                      {Object.entries(STATUS_LABEL).map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Reason">
                    <Input name="reason" placeholder="e.g. Reported not powering on by ICU staff" />
                  </Field>
                  <SubmitButton variant="secondary">Update condition</SubmitButton>
                </ActionForm>
              </Card>
            </>
          ) : (
            <Card>
              <p className="text-sm text-slate-600">
                You can view this machine. Only engineers assigned to {device.department.hospital.name} can record maintenance.
              </p>
            </Card>
          )}

          <Card title="Recent changes">
            {changes.length === 0 ? (
              <EmptyState>No changes logged.</EmptyState>
            ) : (
              <ul className="-my-2 divide-y divide-slate-100">
                {changes.map((c) => (
                  <li key={c.id} className="py-2 text-sm">
                    <p className="text-slate-800">{c.summary}</p>
                    <p className="text-xs text-slate-500">
                      {c.user?.name ?? "Deleted user"} · {formatDateTime(c.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function Stat({ label, value, note, tone }: { label: string; value: React.ReactNode; note?: string; tone?: "red" | "amber" }) {
  return (
    <div
      className={cn(
        "rounded-xl border bg-white p-4 shadow-sm",
        tone === "red" ? "border-red-200 bg-red-50" : tone === "amber" ? "border-amber-200 bg-amber-50" : "border-slate-200",
      )}
    >
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-900">{value}</p>
      {note && <p className={cn("text-xs", tone === "red" ? "text-red-700" : tone === "amber" ? "text-amber-700" : "text-slate-500")}>{note}</p>}
    </div>
  );
}
