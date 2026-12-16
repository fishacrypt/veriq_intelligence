/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', 'sans-serif'],
        sans: ['"DM Sans"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'Menlo', 'monospace'],
      },
      colors: {
        shell: '#19191a',
        panel: '#252527',
        panel2: '#2d2d30',
        line: 'rgba(255,255,255,0.06)',
        mint: { DEFAULT: '#7ee8a8', soft: '#4ade80', deep: '#1f3d2d' },
        mute: '#8d8d93',
      },
      keyframes: {
        pulseRing: { '0%': { opacity: '0.5', transform: 'scale(0.9)' }, '100%': { opacity: '0', transform: 'scale(1.9)' } },
        floaty: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-4px)' } },
        fadeUp: { '0%': { opacity: '0', transform: 'translateY(6px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        shimmer: { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
        orbit: { to: { transform: 'rotate(360deg)' } },
      },
      animation: {
        pulseRing: 'pulseRing 2.8s ease-out infinite',
        floaty: 'floaty 7s ease-in-out infinite',
        fadeUp: 'fadeUp .35s ease-out both',
        shimmer: 'shimmer 1.6s linear infinite',
        orbit: 'orbit 90s linear infinite',
      },
    },
  },
  plugins: [],
}
