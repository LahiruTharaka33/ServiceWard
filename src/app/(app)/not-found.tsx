import { ButtonLink } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="py-20 text-center">
      <h1 className="text-xl font-semibold">Not found</h1>
      <p className="mt-2 text-sm text-slate-500">This page doesn&apos;t exist, or you don&apos;t have access to it.</p>
      <div className="mt-6">
        <ButtonLink href="/" variant="secondary">
          Back to dashboard
        </ButtonLink>
      </div>
    </div>
  );
}
