import type { TimelineItem } from '@/components/profile/profile-timeline';

/** Timeline items sent with the page, and how many more each time the reader nears the end. */
export const TIMELINE_PAGE_SIZE = 30;

export interface TimelinePage {
  items: TimelineItem[];
  /** Everything the person did, so the list knows when it has it all. */
  total: number;
}

/** One page of a timeline that is already sorted, newest first. */
export const timelinePage = (items: TimelineItem[], offset = 0): TimelinePage => ({
  items: items.slice(offset, offset + TIMELINE_PAGE_SIZE),
  total: items.length,
});
