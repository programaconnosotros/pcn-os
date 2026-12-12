// A draft event (publishedAt null) is only seen by whoever can edit it: every public list,
// search, feed and sitemap reads events through PUBLISHED_EVENT.

/** Events anyone can see: not deleted and published. */
export const PUBLISHED_EVENT = { deletedAt: null, publishedAt: { not: null } } as const;

export const isEventDraft = (event: { publishedAt: Date | null }) => event.publishedAt === null;
