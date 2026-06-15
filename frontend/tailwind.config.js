/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        panel: {
          bg: '#1e1e1e',
          border: '#333333',
          header: '#252526',
          hover: '#2a2d2e',
        },
        accent: {
          DEFAULT: '#0078d4',
          hover: '#1a86d9',
        },
      },
    },
  },
  plugins: [],
}
