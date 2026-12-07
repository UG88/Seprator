/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Poppins"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        seprator: {
          primary: 'var(--seprator-primary)',
          'primary-hover': 'var(--seprator-primary-hover)',
          cyan: 'var(--seprator-accent-cyan)',
          bg: 'var(--seprator-background)',
          sidebar: 'var(--seprator-sidebar)',
          card: 'var(--seprator-card)',
          surface: 'var(--seprator-surface)',
          border: 'var(--seprator-border-default)',
          text: 'var(--seprator-text-primary)',
          muted: 'var(--seprator-text-muted)',
          subtle: 'var(--seprator-text-subtle)',
        },
      },
      borderRadius: {
        seprator: 'var(--seprator-radius)',
      },
    },
  },
  plugins: [],
};
