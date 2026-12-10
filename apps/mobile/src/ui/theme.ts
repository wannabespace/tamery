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
    info: '#51a2ff',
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
    info: '#2b7fff',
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

// WARN(sync): Tailwind's `/<n>` steps the web uses; `border` is already translucent, so it takes none.
type Tint = 0.05 | 0.1 | 0.15 | 0.25

// WARN(sync): The mark's own gradient, sampled from brand/cyan-inverse.png; the tile and the glow take their stops from here.
export const brand = {
  glass: ['#ffffff', '#eaf3ff', '#bcd8ff'],
  gradient: ['#62d2ff', '#1f8fff', '#0a55e6'],
  night: ['#0b1220', '#070a12'],
  sky: '#62d2ff',
}

// WARN(sync): Engine marks drawn in `currentColor` take their vendor's colour on the phone.
export const markColors = {
  clickhouse: '#ffcc00',
  mariadb: '#c0765a',
  turso: '#4ff8d2',
}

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
  bold: 'Geist-Bold',
  medium: 'Geist-Medium',
  mono: 'GeistMono-Regular',
  monoMedium: 'GeistMono-Medium',
  regular: 'Geist-Regular',
  semibold: 'Geist-SemiBold',
}

export const textSizes = {
  '3xl': { fontSize: 34, letterSpacing: -1, lineHeight: 40 },
  '4xl': { fontSize: 46, letterSpacing: -1.8, lineHeight: 48 },
  '2xl': { fontSize: 28, letterSpacing: -0.6, lineHeight: 34 },
  '2xs': { fontSize: 11, lineHeight: 14 },
  base: { fontSize: 17, lineHeight: 22 },
  lg: { fontSize: 20, letterSpacing: -0.3, lineHeight: 26 },
  sm: { fontSize: 15, lineHeight: 20 },
  xl: { fontSize: 22, letterSpacing: -0.4, lineHeight: 28 },
  xs: { fontSize: 13, lineHeight: 18 },
}

export const maxFontScale = { body: 2, data: 1.3, display: 1.25 }

export const motion = {
  duration: { base: 200, fast: 150, press: 120, slow: 300 },
  easing: Easing.bezier(0.32, 0.72, 0, 1),
  out: Easing.bezier(0.23, 1, 0.32, 1),
}

export const useTheme = () => {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light'
  const colors = palette[scheme]
  return {
    colors,
    scheme,
    tint: (name: Exclude<ColorName, 'border'>, opacity: Tint) =>
      `${colors[name]}${Math.round(opacity * 255)
        .toString(16)
        .padStart(2, '0')}`,
  }
}
