import type { ModelName } from '@/lib/prisma-models';

/**
 * Every table the feed is built from (src/lib/feed.ts). The cached feed expires when any of them
 * is written, and the same writes tell open feeds to refresh (src/lib/realtime-signals.ts).
 */
export const FEED_MODELS = [
  'Event',
  'Talk',
  'TalkSpeaker',
  'User',
  'GalleryItem',
  'Setup',
  'Project',
  'IdentityLink',
  'ForumPost',
  'ForumCategory',
  'ForumComment',
  'Advice',
  'Announcement',
  'News',
  'BlogPost',
  'Testimonial',
  'WorkPlace',
  'JobOffers',
  'Recommendation',
  'HiddenConsejo',
  'UserBadge',
  'Badge',
  'HiddenFeedItem',
] as const satisfies readonly ModelName[];
