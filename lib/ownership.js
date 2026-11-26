/**
 * Hotels owned by the publisher of this guide. Every page that shows one of
 * these must disclose it where the reader sees the hotel (listing line, card
 * badge, detail page note), not only in the footer.
 */
export const PUBLISHER_OWNED_HOTEL_SLUGS = ["layan-hotel-and-spa"];

export const isPublisherOwned = (hotel) =>
  !!hotel?.slug && PUBLISHER_OWNED_HOTEL_SLUGS.includes(hotel.slug);

export const OWNED_BADGE_TEXT = "Owned by this guide’s publisher";
