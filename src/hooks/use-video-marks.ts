'use client';

import { useCallback } from 'react';
import { useContentMarks } from './use-content-marks';

/**
 * The user's marks on YouTube videos: watched and "ver después". Marking a video as watched takes
 * it off the watch-later list, the same way reading an article takes it off "para leer".
 */
export function useVideoMarks() {
  const marks = useContentMarks('video');
  const watched = marks.ids('watched');
  const later = marks.ids('later');
  const { set } = marks;

  const toggleWatched = useCallback(
    (id: string) => {
      const value = !watched.has(id);
      set([
        { contentId: id, mark: 'watched', value },
        ...(value && later.has(id)
          ? [{ contentId: id, mark: 'later' as const, value: false }]
          : []),
      ]);
    },
    [watched, later, set],
  );

  const toggleLater = useCallback(
    (id: string) => set([{ contentId: id, mark: 'later', value: !later.has(id) }]),
    [later, set],
  );

  return {
    isAuthenticated: marks.isAuthenticated,
    isLoading: marks.isLoading,
    watched,
    later,
    toggleWatched,
    toggleLater,
  };
}
