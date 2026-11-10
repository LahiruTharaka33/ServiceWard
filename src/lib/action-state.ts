/** What every form server action returns. */
export type ActionState = {
  error?: string;
  ok?: string;
};

/** Reads a trimmed string from a form; empty becomes null. */
export function str(formData: FormData, key: string): string | null {
  const v = formData.get(key);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
}
