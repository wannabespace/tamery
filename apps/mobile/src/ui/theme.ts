import { Easing, useColorScheme } from 'react-native'

// WARN(sync): The palette is `:root` and `.dark` in packages/ui/src/styles/globals.css converted to sRGB; change both together.
const palette = {
  dark: {
    accent: '#212224',
    background: '#1e2023',
    body: '#191a1c',
    border: '#ffffff0a',
    destructive: '#ff6467',
    foreground: '#fafafa',
    input: '#232529',
    muted: '#151619',
    mutedForeground: '#a0a0a0',
    popover: '#212326',
    primary: '#006eff',
    primaryForeground: '#eff6ff',
    success: '#00bc7d',
    warning: '#e19c00',
  },
  light: {
    accent: '#e8e8e9',
    background: '#fafafb',
    body: '#f3f3f4',
    border: '#0000000f',
    destructive: '#e7000b',
    foreground: '#121212',
    input: '#ffffff',
    muted: '#e3e3e4',
    mutedForeground: '#717171',
    popover: '#ffffff',
    primary: '#006eff',
    primaryForeground: '#eff6ff',
    success: '#16a34a',
    warning: '#f0b100',
  },
}

export type ColorName = keyof typeof palette.light

export const radius = {
  '2xl': 18,
  '3xl': 22,
  '4xl': 26,
  full: 999,
  lg: 10,
  md: 8,
  sm: 6,
  xl: 14,
}

export const space = (steps: number) => steps * 4

// WARN(engine): Embedded fonts register under their PostScript names, not the file names `expo-font` lists in app.json.
export const fonts = {
  medium: 'Geist-Medium',
  mono: 'Menlo',
  regular: 'Geist-Regular',
  semibold: 'Geist-SemiBold',
}

export const textSizes = {
  '2xl': { fontSize: 28, letterSpacing: -0.7, lineHeight: 34 },
  '2xs': { fontSize: 11, lineHeight: 14 },
  base: { fontSize: 17, lineHeight: 24 },
  lg: { fontSize: 20, letterSpacing: -0.3, lineHeight: 26 },
  sm: { fontSize: 15, lineHeight: 20 },
  xl: { fontSize: 24, letterSpacing: -0.5, lineHeight: 30 },
  xs: { fontSize: 13, lineHeight: 18 },
}

export const motion = {
  duration: { base: 200, fast: 150, slow: 300 },
  easing: Easing.bezier(0.32, 0.72, 0, 1),
}

export const useTheme = () => {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light'
  return { colors: palette[scheme], scheme }
}
