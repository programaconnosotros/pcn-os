/**
 * Links that land on one item of a list page (a video, a talk, an article…) instead of the top
 * of the page: `?item=<id>` names it, and `<ScrollToItem />` on the page scrolls to the element
 * whose DOM id is `itemAnchorId(id)` and lights it up for a moment.
 */
export const ITEM_PARAM = 'item';

/** The DOM id of a list item that links can point at. */
export const itemAnchorId = (id: string) => `item-${id}`;

/** `path` (which may carry its own query, like `/charlas?tab=externas`) pointing at item `id`. */
export const itemHref = (path: string, id: string) => {
  const [pathname, query = ''] = path.split('?');
  const params = new URLSearchParams(query);
  params.set(ITEM_PARAM, id);
  return `${pathname}?${params}`;
};

/** The item a page was opened on, if any. */
export const requestedItem = (search: string) => new URLSearchParams(search).get(ITEM_PARAM);
