/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Dark "field instrument" theme. The interface itself is warm and colourless;
        // colour is kept for data (the three modules) and for warnings.
        paper: '#1B1916', // page background (basalt)
        surface: '#24211E', // panels
        raised: '#2E2A26', // inputs, hovered rows
        ink: '#EDE7DC', // main text (bone)
        muted: '#A89E92', // secondary text
        line: '#3B3631', // borders and dividers
        // Interactive elements use bone, not a brand colour
        accent: { DEFAULT: '#EDE7DC', dark: '#FFFFFF', soft: 'rgba(237, 231, 220, 0.08)' },
        // One colour per module, used the same way everywhere
        water: '#5AA9E6',
        methane: '#EC8B3E',
        land: '#8DC35A',
        // Warnings
        warn: '#E2C35A',
        danger: '#F0706A',
      },
      fontFamily: {
        sans: ['"Public Sans Variable"', 'system-ui', 'sans-serif'],
        display: ['"Archivo Variable"', '"Public Sans Variable"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
