import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";

async function LegacyLoginRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactNode> {
  const params = await searchParams;
  const rawError = Array.isArray(params.error) ? params.error[0] : params.error;

  if (rawError) {
    redirect(`/portal/login?error=${encodeURIComponent(rawError)}`);
  }

  redirect("/portal/login");
}

export default function LegacyLoginPage({
  searchParams,
}: PageProps<"/login">) {
  return (
    <Suspense fallback={null}>
      <LegacyLoginRedirect searchParams={searchParams} />
    </Suspense>
  );
}
