import { useWindowDimensions } from 'react-native';

/** Phone: one full-width card per row (YouTube mobile). Wider screens: a grid (YouTube desktop / tablet). */
export function useColumns() {
  const { width } = useWindowDimensions();
  const cols = width < 640 ? 1 : width < 1000 ? 2 : width < 1400 ? 3 : 4;
  return { cols, width, gutter: cols === 1 ? 0 : 16 };
}
