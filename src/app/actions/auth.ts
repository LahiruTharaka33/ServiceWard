"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { createSession, deleteSession } from "@/lib/session";
import { str, type ActionState } from "@/lib/action-state";

export async function login(_: ActionState, formData: FormData): Promise<ActionState> {
  const email = str(formData, "email")?.toLowerCase();
  const password = formData.get("password");
  if (!email || typeof password !== "string" || !password) {
    return { error: "Enter your email and password." };
  }

  const user = await db.user.findUnique({ where: { email } });
  // Same message whether the email or the password is wrong.
  const valid = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!user || !valid) return { error: "Email or password is incorrect." };
  if (!user.active) return { error: "This account has been deactivated. Contact an administrator." };

  await createSession(user.id);
  redirect("/");
}

export async function logout() {
  await deleteSession();
  redirect("/login");
}
