/** The 11-character YouTube id in a watch, youtu.be, embed, shorts or live URL, or null. */
export const youtubeId = (url: string | null | undefined) =>
  url?.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/)?.[1] ?? null;
