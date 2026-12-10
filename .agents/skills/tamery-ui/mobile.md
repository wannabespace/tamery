# Mobile (`apps/mobile`)

iOS 26 Liquid Glass in Tamery's palette; no pre-26 fallback.

- **Chrome is native, never drawn**: `NativeTabs`, native `Stack` headers and `Glass` are the only glass, and it only floats over content (tab bar, header, composer). Bodies, cards, rows and sheets are flat fills.
- **One tint**: only a screen's primary action is `primary`; labels are a dot plus text, never filled chips or glows.
- **Tokens mirror the web**: `ui/theme.ts` is `globals.css` in sRGB; no literal colour elsewhere. Spacing is `space()`, nested radius = outer − padding.
- **Motion**: `Press` scale .97, `motion.out`; no animation on high-frequency taps; haptics only on committing actions.
- **Fonts are PostScript names** (`Geist-SemiBold`); data digits take `numeric`.
- A `GlassView` renders only on iOS 26+ in a dev build, never Expo Go.
