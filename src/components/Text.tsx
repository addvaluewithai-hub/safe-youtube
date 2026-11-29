import { Text as RNText, StyleSheet, type TextProps } from 'react-native';

import { FONT } from '@/lib/theme';

/**
 * Drop-in Text that uses the rounded "Baloo Bhaijaan 2" family (Arabic + Latin).
 * fontWeight is mapped to the matching font file, because custom fonts ignore fontWeight on Android.
 */
export function Text({ style, ...rest }: TextProps) {
  const flat = StyleSheet.flatten(style) ?? {};
  const w = String(flat.fontWeight ?? '400');
  const fontFamily =
    flat.fontFamily ??
    (w === '800' || w === '900' || w === 'heavy' || w === 'black'
      ? FONT.extrabold
      : w === '700' || w === 'bold'
        ? FONT.bold
        : w === '600' || w === 'semibold'
          ? FONT.semibold
          : w === '500' || w === 'medium'
            ? FONT.medium
            : FONT.regular);
  return <RNText {...rest} style={[flat, { fontFamily, fontWeight: undefined }]} />;
}
