export type Channel = {
  id: string;
  title: string;
  handle: string;
  avatar: string;
};

/** Parent-only logs. There is deliberately no way to clear them from the app. */
export type WatchEntry = { id: string; title: string; channelTitle: string; thumbnail: string; at: number };
export type SearchEntry = { q: string; at: number; results: number };

export type Video = {
  id: string;
  title: string;
  channelId: string;
  channelTitle: string;
  published: string;
  thumbnail: string;
  views: number | null;
  description: string;
  duration?: number | null;
  short?: boolean;
};
