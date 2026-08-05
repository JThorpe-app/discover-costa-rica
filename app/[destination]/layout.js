import { notFound } from "next/navigation";
import { getDestinationBySlug, getPublishedDestinations } from "@/lib/destinations";

/**
 * Resolves the destination once for every page beneath it. Pages read it
 * again from the same cached query — Next dedupes identical fetches within
 * a render pass.
 */
export async function generateStaticParams() {
  const destinations = await getPublishedDestinations();
  return destinations.map((d) => ({ destination: d.slug }));
}

export async function generateMetadata({ params }) {
  const { destination: slug } = await params;
  const destination = await getDestinationBySlug(slug);
  if (!destination) return { title: "Not found" };

  return {
    title: destination.meta_title ?? `Discover ${destination.name}, ${destination.country?.name}`,
    description: destination.meta_description ?? destination.description,
    openGraph: {
      title: destination.meta_title ?? `Discover ${destination.name}`,
      description: destination.meta_description ?? destination.description,
      images: destination.heroUrl ? [destination.heroUrl] : undefined,
    },
  };
}

export default async function DestinationLayout({ children, params }) {
  const { destination: slug } = await params;
  const destination = await getDestinationBySlug(slug);
  if (!destination) notFound();
  return children;
}
