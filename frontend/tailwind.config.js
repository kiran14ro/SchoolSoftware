/** @type {import('tailwindcss').Config} */

// NOTE: the whole app is themed after /hr (sky -> indigo -> violet).
// `blue` is remapped to Tailwind's `sky` and `gray` to `slate` so that every
// existing page (78 of them) instantly matches the HR design language.
const sky = {
  50: '#f0f9ff', 100: '#e0f2fe', 200: '#bae6fd', 300: '#7dd3fc', 400: '#38bdf8',
  500: '#0ea5e9', 600: '#0284c7', 700: '#0369a1', 800: '#075985', 900: '#0c4a6e',
  950: '#082f49',
};

const slate = {
  50: '#f8fafc', 100: '#f1f5f9', 200: '#e2e8f0', 300: '#cbd5e1', 400: '#94a3b8',
  500: '#64748b', 600: '#475569', 700: '#334155', 800: '#1e293b', 900: '#0f172a',
  950: '#020617',
};

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        blue: sky,
        blueDark: '#0c4a6e',
        gray: slate,
        primary: '#0ea5e9',
        secondary: '#6366f1',
        accent: '#8b5cf6',
        success: '#10B981',
        warning: '#F59E0B',
        danger: '#EF4444',
        background: '#F6FAFF',
        card: '#FFFFFF',
        sidebar: '#4338ca',
        text: '#334155',
        border: '#e2e8f0',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        heading: ['Mukta', 'Inter', 'system-ui', 'sans-serif'],
      },
      // Used by the delete confirmation. The keyframes live in index.css.
      animation: {
        wobble: 'wobble .6s ease-in-out .1s 1',
        pop: 'pop .3s ease-out',
        twinkle: 'twinkle 2.4s ease-in-out infinite',
        shakeNo: 'shakeNo .4s ease-in-out',
      },
    },
  },
  plugins: [],
}
