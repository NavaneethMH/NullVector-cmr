// The same colours as tailwind.config.js, for places that need a hex value
// (charts, map layers, canvas). Keep the two in step.
export const THEME = {
  paper: '#1B1916',
  surface: '#24211E',
  raised: '#2E2A26',
  ink: '#EDE7DC',
  muted: '#A89E92',
  line: '#3B3631',
  grid: '#332F2B',
  water: '#5AA9E6',
  methane: '#EC8B3E',
  land: '#8DC35A',
  warn: '#E2C35A',
  danger: '#F0706A',
}

// Shared Recharts styling for the dark theme
export const AXIS_TICK = { fontSize: 11, fill: THEME.muted }
export const TOOLTIP_STYLE = {
  background: THEME.raised,
  border: `1px solid ${THEME.line}`,
  borderRadius: 4,
  fontSize: 12,
  color: THEME.ink,
}
