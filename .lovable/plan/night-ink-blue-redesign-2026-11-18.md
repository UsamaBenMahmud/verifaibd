# Night Ink Blue redesign

## Look
- Dark by default: deep navy background #0B1020, cards #151B33, soft white text #EDEFF7, blue #2F5DFF accents, amber #F5A524 highlights.
- Real / Fake / Uncertain verdict colors stay distinct and readable on dark.
- Remove heavy shadows and bright gradients; use thin borders and faint glows instead.

## Light mode
- Stays available as an option, but calmer: flat paper background, no big shadows, muted blue.

## Subtle effects
- Cards tilt slightly toward the mouse and get a soft blue edge glow on hover.
- Buttons lift a little on hover.
- Upload box gets a faint grid "scan" background.
- Effects switch off for people who prefer reduced motion and on touch phones.

## Keep
- "Checked, then deleted. Never stored." promise, Bangla text, detection and all pages work as now.

## Technical details
- Update tokens in src/styles.css (dark as default `:root`/class), theme provider default to dark.
- Add small `TiltCard` wrapper (pointer-based CSS transform, no 3D library) and apply to home/pricing/dashboard cards.
- Update palette memory (dark default, Night Ink Blue).
- Screenshot check: home + /detect in dark, light, Bangla, phone width.
