import type { Metadata } from "next";
import { ShareView } from "@/features/share/share-view";

// Shared CVs hold personal details: keep them out of search engines.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

/** Public, read-only view of one shared document (anyone with the link). */
export default async function SharePage({ params }: PageProps<"/share/[token]">) {
  const { token } = await params;
  return <ShareView token={token} />;
}
