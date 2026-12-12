import { redirect } from "next/navigation";

// Next.js 15: route params arrive as a Promise.
export default async function LocaleRootPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect(`/${locale}/login`);
}
