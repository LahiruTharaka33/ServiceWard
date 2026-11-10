import Link from "next/link";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { Card, EmptyState, PageHeader, Table, Td, Th, buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Change log" };

const PAGE_SIZE = 50;

const entityLink: Record<string, (id: string) => string> = {
  Device: (id) => `/devices/${id}`,
  Hospital: (id) => `/hospitals/${id}`,
  User: (id) => `/admin/users/${id}`,
};

export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  await requireAdmin();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const [entries, total] = await Promise.all([
    db.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true } } },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.auditLog.count(),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <PageHeader title="Change log" subtitle="Every change made in the system: who, what and when. Entries cannot be edited or deleted." />
      <Card>
        {entries.length === 0 ? (
          <EmptyState>No changes logged yet.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Who</Th>
                <Th>What</Th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => {
                const href = entityLink[e.entityType]?.(e.entityId);
                return (
                  <tr key={e.id}>
                    <Td className="whitespace-nowrap text-slate-500">{formatDateTime(e.createdAt)}</Td>
                    <Td className="whitespace-nowrap">{e.user?.name ?? "Deleted user"}</Td>
                    <Td>{href ? <Link href={href} className="hover:text-teal-700">{e.summary}</Link> : e.summary}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
      {pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
          <span>
            Page {page} of {pages}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link href={`/admin/audit?page=${page - 1}`} className={buttonClass("secondary")}>
                Newer
              </Link>
            )}
            {page < pages && (
              <Link href={`/admin/audit?page=${page + 1}`} className={buttonClass("secondary")}>
                Older
              </Link>
            )}
          </div>
        </div>
      )}
    </>
  );
}
