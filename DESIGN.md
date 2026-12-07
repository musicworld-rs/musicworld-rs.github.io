# musicworld-rs Site Design System

## Direction
- **Tone:** Clean, organized, readable, modern dark-mode preservation showcase with a single tactile focal point (the matte-charcoal 240×400 handheld frame housing either the `music world RS` emblem or the live WebAssembly canvas).
- **Palette (Dark Mode):**
  - Ground: `#0F1014` (deep matte charcoal)
  - Surface: `#16171D` (panel body), `#1E2028` (muted chip/well)
  - Borders: `#272933` (hairline), `#393C4A` (strong interactive edge)
  - Ink: `#F2F2F5` (primary), `#A8AAB8` (secondary), `#858899` (tertiary)
  - Accent: `#6B93FF` (links/focus), `#325EE6` (primary Cobalt Blue button), `#274FD1` (hover), `#192340` (active tint)
  - Device bezel: `#1B1D25` body, `#363948` edge, `#0A0B0F` screen recess
  - Semantic: `#4CD498` / `#11261D` (status ok), `#F47C88` / `#2A1518` (status error)
- **Typography (self-hosted variable WOFF2 in `assets/fonts/`):**
  - Display: `Bricolage Grotesque` (weights 400–700, `-0.03em` to `-0.02em` tracking)
  - Body: `Source Sans 3` (weights 400–600, `16px` base, `1.6` line-height, `54–65ch` measure)
  - Mono: `JetBrains Mono` (strictly for checksums, CLI commands, keycaps, and technical specs with `tabular-nums`)
- **Geometry & Elevation:**
  - 4 px spacing rhythm (`12`, `16`, `20`, `24`, `28`, `56`).
  - Nested radii: handheld frame `26px` / `16px` padding → `10px` inner screen; player bezel `24px` / `14px` padding → `10px` inner viewport; controls `8–10px`; panels `12–16px`.
  - Flat hairline borders for all content surfaces; soft offset drop shadow reserved exclusively for the handheld device bezel.
