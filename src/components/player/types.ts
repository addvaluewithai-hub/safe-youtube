export type PlayerMsg =
  | { type: 'ready'; duration: number }
  | { type: 'time'; current: number; duration: number; buffered: number }
  | { type: 'state'; state: number } // -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
  | { type: 'error'; code: number }
  | { type: 'tap' };

export type PlayerCmd = { cmd: 'play' } | { cmd: 'pause' } | { cmd: 'seek'; to: number } | { cmd: 'mute' } | { cmd: 'unmute' };

export type SurfaceHandle = { send: (c: PlayerCmd) => void };

export type SurfaceProps = {
  videoId: string;
  onMessage: (m: PlayerMsg) => void;
};
