import { redirect } from "next/navigation";
import { getPublishedDestinations } from "@/lib/destinations";

/**
 * Root. While there is a single published destination this redirects to it.
 * When a second destination goes live, replace the redirect with a real
 * index page — the routes underneath already exist.
 */
export default async function RootPage() {
  const destinations = await getPublishedDestinations();
  redirect(`/${destinations[0]?.slug ?? "manuel-antonio"}`);
}
