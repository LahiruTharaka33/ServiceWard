"use client";

import { useState } from "react";
import type { Role } from "@/generated/prisma/enums";
import { ROLE_LABEL } from "@/lib/labels";
import type { ActionState } from "@/lib/action-state";
import { ActionForm, SubmitButton } from "./action-form";
import { Field, Input, Select } from "./ui";

type Hospital = { id: string; name: string };

export function UserForm({
  action,
  hospitals,
  user,
  submitLabel,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  hospitals: Hospital[];
  user?: { name: string; email: string; role: Role; jobTitle: string | null; hospitalId: string | null; active: boolean; assignedHospitalIds: string[] };
  submitLabel: string;
}) {
  const [role, setRole] = useState<Role>(user?.role ?? "STAFF");

  return (
    <ActionForm action={action}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name">
          <Input name="name" defaultValue={user?.name} required />
        </Field>
        <Field label="Email (used to sign in)">
          <Input name="email" type="email" defaultValue={user?.email} required />
        </Field>
        <Field label="Role">
          <Select name="role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Job title (optional)">
          <Input name="jobTitle" defaultValue={user?.jobTitle ?? ""} placeholder="e.g. Consultant Radiologist" />
        </Field>
      </div>

      {role === "STAFF" && (
        <Field label="Hospital" hint="Doctors and staff can view this hospital's machines only.">
          <Select name="hospitalId" defaultValue={user?.hospitalId ?? ""} required>
            <option value="" disabled>
              Choose…
            </option>
            {hospitals.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </Select>
        </Field>
      )}

      {role === "ENGINEER" && (
        <fieldset>
          <legend className="mb-1 text-sm font-medium text-slate-700">Assigned hospitals</legend>
          <p className="mb-2 text-xs text-slate-500">The engineer can view and record maintenance for machines in these hospitals.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {hospitals.map((h) => (
              <label key={h.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <input type="checkbox" name="assignedHospitalIds" value={h.id} defaultChecked={user?.assignedHospitalIds.includes(h.id)} className="size-4 accent-teal-700" />
                {h.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {role === "ADMIN" && <p className="text-sm text-slate-600">Administrators can see and change everything.</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={user ? "Reset password (optional)" : "Starting password"}
          hint={user ? "Leave empty to keep the current password." : "At least 10 characters. Share it with the person securely."}
        >
          <Input name="password" type="password" autoComplete="new-password" minLength={10} required={!user} />
        </Field>
        {user && (
          <Field label="Account">
            <Select name="active" defaultValue={user.active ? "on" : "off"}>
              <option value="on">Active</option>
              <option value="off">Deactivated (cannot sign in)</option>
            </Select>
          </Field>
        )}
      </div>

      <SubmitButton>{submitLabel}</SubmitButton>
    </ActionForm>
  );
}
