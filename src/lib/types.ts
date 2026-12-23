export type Channel = {
  id: string;
  title: string;
  handle: string;
  avatar: string;
  subscribers?: string;
  verified?: boolean;
};

export type Playlist = { id: string; title: string; channelTitle: string; channelId: string; thumbnail: string; count: string; verified?: boolean };

/** the sections of a channel's page that can be fetched */
export type ChannelList = 'latest' | 'popular' | 'shorts';

export type SearchItem =
  | { kind: 'video'; video: Video }
  | { kind: 'channel'; channel: Channel }
  | { kind: 'playlist'; playlist: Playlist };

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
  channelAvatar?: string;
  /** set when the video came from an approved playlist */
  playlistId?: string;
  /** YouTube gave no publish date; `published` is only a sort key */
  noDate?: boolean;
  verified?: boolean;
};
