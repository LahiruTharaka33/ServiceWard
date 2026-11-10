import type { Device } from "@/generated/prisma/client";
import { STATUS_LABEL } from "@/lib/labels";
import { toDateInput } from "@/lib/dates";
import type { ActionState } from "@/lib/action-state";
import { ActionForm, SubmitButton } from "./action-form";
import { Field, Input, Select, Textarea } from "./ui";

type Option = { id: string; name: string };

export function DeviceForm({
  action,
  device,
  hospitals,
  types,
  submitLabel,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  device?: Device;
  hospitals: (Option & { departments: Option[] })[];
  types: (Option & { defaultIntervalDays: number })[];
  submitLabel: string;
}) {
  return (
    <ActionForm action={action}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Asset tag" hint="Unique ID on the machine's sticker, e.g. CGH-RAD-004">
          <Input name="assetTag" defaultValue={device?.assetTag} required className="font-mono uppercase" />
        </Field>
        <Field label="Machine type">
          <Select name="deviceTypeId" defaultValue={device?.deviceTypeId ?? ""} required>
            <option value="" disabled>
              Choose…
            </option>
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} (every {t.defaultIntervalDays} days)
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Department" className="sm:col-span-2">
          <Select name="departmentId" defaultValue={device?.departmentId ?? ""} required>
            <option value="" disabled>
              Choose…
            </option>
            {hospitals.map((h) => (
              <optgroup key={h.id} label={h.name}>
                {h.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>
        <Field label="Manufacturer">
          <Input name="manufacturer" defaultValue={device?.manufacturer ?? ""} />
        </Field>
        <Field label="Model">
          <Input name="model" defaultValue={device?.model ?? ""} />
        </Field>
        <Field label="Serial number">
          <Input name="serialNumber" defaultValue={device?.serialNumber ?? ""} className="font-mono" />
        </Field>
        <Field label="Service interval (days)" hint="Leave empty to use the machine type's default.">
          <Input name="serviceIntervalDays" type="number" min={7} max={1825} defaultValue={device?.serviceIntervalDays} />
        </Field>
        <Field label="Installed on">
          <Input name="installDate" type="date" defaultValue={toDateInput(device?.installDate)} />
        </Field>
        <Field label="Warranty ends">
          <Input name="warrantyExpiry" type="date" defaultValue={toDateInput(device?.warrantyExpiry)} />
        </Field>
        <Field label="Condition">
          <Select name="status" defaultValue={device?.status ?? "OPERATIONAL"}>
            {Object.entries(STATUS_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Notes" className="sm:col-span-2">
          <Textarea name="notes" defaultValue={device?.notes ?? ""} />
        </Field>
      </div>
      <p className="text-xs text-slate-500">
        Last and next service dates are not entered here. They are calculated from maintenance records.
      </p>
      <SubmitButton>{submitLabel}</SubmitButton>
    </ActionForm>
  );
}
