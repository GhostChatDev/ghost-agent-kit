# Design: ghost-agent-kit site (docs/)

Style: Ghost Code console look. Dark first: a deep navy desk, ghost-white text, one cyan accent, monospace titles, thin hairlines. Light mode uses the same layout with ink on paper.
The one detail to remember: the hero shows a small "step log" strip (model → tool → route → gate → stop), like a run trace.

## Colours (CSS variables in docs/index.html)
| Token | Dark | Light |
|---|---|---|
| --bg | #0b0f17 | #f5f7fb |
| --panel | #121826 | #ffffff |
| --line | #243049 | #d3dae6 |
| --text | #e9eef7 | #111827 |
| --muted | #9aa7bd | #4b5567 |
| --accent | #4fd1e8 | #0b6f86 |
| --accent-text | #04121a | #ffffff |
| --ok | #4cc27a | #12763a |
| --bad | #ff7a70 | #b3261e |

Contrast: text and muted on bg and panel are above 4.5:1 in both modes.

## Type
- Body: system-ui, 16px / 1.55. Small: 14px. Labels: 13px.
- Titles: ui-monospace. h1 32px (28px on phone), h2 20px.
- All numbers in tables: tabular-nums, right aligned.

## Spacing and shape
- Spacing: 4, 8, 12, 16, 24, 32.
- Radius: 8px (panels, buttons), 999px (badge, chips).
- One border: 1px solid --line.

## Components
Header bar (logo, title, "Built by Ghost Code" badge), hero (lead, primary button, step-log strip), feature list (4 items, 2 columns on desktop), PR log, code blocks, benchmark table, compare panel (file picker, side-by-side table), footer.

## Layout
- Phone 390px: one column, nothing scrolls sideways, tap targets 44px or more.
- Desktop: max width 880px, centred.
