# Mobile (`apps/mobile`)

iOS 26 Liquid Glass in Tamery's palette; no pre-26 fallback.

- **Chrome is native, never drawn**: `NativeTabs`, a native `Stack` header and `Glass` (`GlassView`) are the only glass.
- **Glass floats over content**: tab bar, header, composer, icon buttons. Bodies and cards are flat `body`/`background` fills: no glass in glass, no glass rows.
- **One tint**: only a screen's primary action is tinted `primary`.
- **Tokens mirror the web**: `ui/theme.ts` is `globals.css` in sRGB; radius keeps its ratios on a 10pt base; no literal colour elsewhere.
- **Glass needs something to refract**: a hero sits on a `primary` radial glow, never bare canvas.
- **Fonts are PostScript names** (`Geist-SemiBold`): a file name silently falls back to the system font.
- A `GlassView` renders only on iOS 26+ in a dev build, never Expo Go: check light and dark on a simulator.
