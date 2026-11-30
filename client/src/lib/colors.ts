import type { Color } from '@twill/engine'

export const COLOR_HEX: Record<Color, string> = {
  crimson: '#ff3d68',
  ocean: '#3aa7ff',
  emerald: '#2fe6a1',
  amber: '#ffb938',
  violet: '#a78bfa',
  rose: '#ff7ac6',
}

export const COLOR_SOFT: Record<Color, string> = {
  crimson: 'rgba(255,61,104,0.18)',
  ocean: 'rgba(58,167,255,0.18)',
  emerald: 'rgba(47,230,161,0.18)',
  amber: 'rgba(255,185,56,0.18)',
  violet: 'rgba(167,139,250,0.18)',
  rose: 'rgba(255,122,198,0.18)',
}

export function colorName(color: Color): string {
  return color.charAt(0).toUpperCase() + color.slice(1)
}
