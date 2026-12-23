export type PlayerMsg =
  | { type: 'ready'; duration: number }
  | { type: 'time'; current: number; duration: number; buffered: number }
  | { type: 'state'; state: number } // -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
  | { type: 'error'; code: number }
  | { type: 'quality'; quality: string }
  | { type: 'tap' };

export type PlayerCmd = { cmd: 'play' } | { cmd: 'pause' } | { cmd: 'seek'; to: number } | { cmd: 'mute' } | { cmd: 'unmute' };

export type SurfaceHandle = { send: (c: PlayerCmd) => void };

export type SurfaceProps = {
  videoId: string;
  /** second to start from; must not change while the player is on screen, or it would reload */
  startAt?: number;
  /** YouTube's own controls, for choosing the quality */
  menu?: boolean;
  onMessage: (m: PlayerMsg) => void;
};
