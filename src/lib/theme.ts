/** TV Kids — a soft, dreamy pastel palette (pink, baby blue, white, sunshine yellow). */

export const K = {
  pink: '#FF9CCB',
  pinkDeep: '#FF5FA8',
  blue: '#9ADBFF',
  blueDeep: '#46B6F2',
  sky: '#E4F5FF',
  skyTop: '#BFE7FF',
  yellow: '#FFD966',
  mint: '#93E6C8',
  lavender: '#C8B5FF',
  peach: '#FFC3A6',
  white: '#FFFFFF',
  ink: '#3B3470',
  inkSoft: '#7E78AD',
};

/** colours that chips, avatars and badges cycle through */
export const CANDY = [K.pinkDeep, K.blueDeep, '#F5B400', '#2DBE8C', '#9B7BFF', '#FF8A5C'];
export const CANDY_SOFT = [K.pink, K.blue, K.yellow, K.mint, K.lavender, K.peach];

export const ACCENT = K.pinkDeep;

const palette = {
  bg: K.sky,
  surface: K.white,
  text: K.ink,
  textSecondary: K.inkSoft,
  chip: K.white,
  chipActive: K.pinkDeep,
  chipActiveText: K.white,
  border: '#D3ECFB',
  skeleton: '#D9F0FF',
  accent: ACCENT,
};

export type Palette = typeof palette;

/** One bright daytime look on purpose — kids' apps read best light and colourful. */
export function usePalette(): Palette {
  return palette;
}

/** soft "floating" shadow used on cards and buttons */
export const softShadow = {
  shadowColor: '#5AA9E6',
  shadowOpacity: 0.18,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 6 },
  elevation: 4,
};

export const FONT = {
  regular: 'BalooBhaijaan2_400Regular',
  medium: 'BalooBhaijaan2_500Medium',
  semibold: 'BalooBhaijaan2_600SemiBold',
  bold: 'BalooBhaijaan2_700Bold',
  extrabold: 'BalooBhaijaan2_800ExtraBold',
};
