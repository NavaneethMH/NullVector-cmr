/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Base surfaces and text
        paper: '#F5F6F3',
        ink: '#1B2622',
        muted: '#58635E',
        line: '#D9DED9',
        // Main action colour (buttons, links, active nav)
        accent: { DEFAULT: '#1E5A44', dark: '#16443A', soft: '#E4EEE8' },
        // One colour per module, used the same way everywhere
        water: '#1D6AA8',
        methane: '#A85B12',
        land: '#4A7A2B',
      },
      fontFamily: {
        sans: ['"Public Sans Variable"', 'system-ui', 'sans-serif'],
        display: ['"Archivo Variable"', '"Public Sans Variable"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
