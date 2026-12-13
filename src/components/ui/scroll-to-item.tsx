'use client';

import { useEffect } from 'react';
import { itemAnchorId, requestedItem } from '@/lib/item-link';

// The item can show up a moment after mount (a tab that switches on load, a list that renders
// after its marks load), so the lookup retries for a while before giving up.
const GIVE_UP_MS = 3000;

/**
 * On a page opened with `?item=<id>` (see src/lib/item-link.ts), scrolls the item into the middle
 * of the screen and highlights it, so a link from the feed lands on what it announced.
 */
export const ScrollToItem = () => {
  useEffect(() => {
    const id = requestedItem(window.location.search);
    if (!id) return;
    const anchor = itemAnchorId(id);
    const start = performance.now();
    let frame = 0;
    const find = () => {
      // Inactive tabs stay mounted but hidden, and two lists of a page can share an id (an
      // article and a book with the same slug): the item is the copy the reader can see.
      const element = [...document.querySelectorAll<HTMLElement>('[id^="item-"]')].find(
        (candidate) =>
          candidate.id === anchor && !candidate.closest('[hidden], [data-state="inactive"]'),
      );
      if (!element) {
        if (performance.now() - start < GIVE_UP_MS) frame = requestAnimationFrame(find);
        return;
      }
      element.scrollIntoView({ block: 'center' });
      element.setAttribute('data-item-focus', '');
      // Children animate too (blinking cursors, glows): only the highlight's own end clears it.
      const clear = (event: AnimationEvent) => {
        if (event.target !== element) return;
        element.removeAttribute('data-item-focus');
        element.removeEventListener('animationend', clear);
      };
      element.addEventListener('animationend', clear);
    };
    frame = requestAnimationFrame(find);
    return () => cancelAnimationFrame(frame);
  }, []);
  return null;
};
