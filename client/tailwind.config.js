/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        crimson: '#ff3d68',
        ocean: '#3aa7ff',
        emerald: '#2fe6a1',
        amber: '#ffb938',
        ink: '#070b14',
      },
      fontFamily: {
        display: ['"Trebuchet MS"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['ui-sans-serif', 'system-ui', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 40px -12px rgba(58,167,255,0.55)',
      },
    },
  },
  plugins: [],
}
