const colors = require('tailwindcss/colors')

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Prompt', 'Outfit', 'sans-serif'],
      },
      colors: {
        // Alias slate to zinc to remove blue/navy tints
        slate: colors.zinc,
      }
    },
  },
  plugins: [],
}
