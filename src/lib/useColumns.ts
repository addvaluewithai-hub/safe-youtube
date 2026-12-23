import { useWindowDimensions } from 'react-native';

export const RAIL_WIDTH = 96;
export const TAB_BAR_HEIGHT = 66;

/** Phone: one full-width card per row and a bottom bar. Wider screens: a grid and a side rail, which leaves the height for videos. */
export function useLayout() {
  const { width: window, height } = useWindowDimensions();
  const wide = window >= 900;
  const width = window - (wide ? RAIL_WIDTH : 0);
  return {
    wide,
    width,
    height,
    /** columns of normal videos */
    cols: width < 640 ? 1 : width < 1000 ? 2 : width < 1400 ? 3 : 4,
    /** columns of Shorts and other tall cards */
    tallCols: Math.max(2, Math.floor(width / 190)),
  };
}
