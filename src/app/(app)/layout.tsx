import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/labels";
import { logout } from "@/app/actions/auth";
import { Logo } from "@/components/logo";
import { NavLinks } from "@/components/nav-links";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();

  const links = [
    { href: "/", label: "Dashboard" },
    { href: "/devices", label: "Machines" },
    { href: "/hospitals", label: "Hospitals" },
  ];
  const adminLinks =
    user.role === "ADMIN"
      ? [
          { href: "/admin/users", label: "Users" },
          { href: "/admin/device-types", label: "Machine types" },
          { href: "/admin/audit", label: "Change log" },
        ]
      : [];

  return (
    <div className="min-h-screen lg:flex">
      <aside className="border-b border-slate-200 bg-white lg:fixed lg:inset-y-0 lg:w-60 lg:border-r lg:border-b-0">
        <div className="flex h-full flex-col">
          <Link href="/" className="flex items-center gap-2.5 px-5 py-4">
            <Logo className="size-8" />
            <span className="text-lg font-semibold tracking-tight">ServiceWard</span>
          </Link>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:overflow-visible lg:pb-0">
            <NavLinks links={links} />
            {adminLinks.length > 0 && (
              <>
                <p className="hidden px-3 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-400 lg:block">Administration</p>
                <NavLinks links={adminLinks} />
              </>
            )}
          </nav>
          <div className="hidden border-t border-slate-200 p-4 lg:block">
            <p className="truncate text-sm font-medium text-slate-900">{user.name}</p>
            <p className="truncate text-xs text-slate-500">{ROLE_LABEL[user.role]}</p>
            <form action={logout} className="mt-3">
              <button className="text-sm text-slate-600 hover:text-slate-900">Sign out</button>
            </form>
          </div>
        </div>
      </aside>
      <div className="flex-1 lg:pl-60">
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2 text-sm lg:hidden">
          <span className="truncate text-slate-700">
            {user.name} · {ROLE_LABEL[user.role]}
          </span>
          <form action={logout}>
            <button className="text-slate-600 hover:text-slate-900">Sign out</button>
          </form>
        </div>
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
