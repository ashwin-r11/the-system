/** Tailwind v3.4 (not v4: v4 needs Safari 16.4+). Tokens live in src/styles/tokens.css. */
const v = (name) => `var(--${name})`;
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  future: { hoverOnlyWhenSupported: true },
  theme: {
    screens: { xs: '375px', sm: '640px', md: '768px', lg: '1024px', xl: '1280px', '2xl': '1536px', '3xl': '1600px', '4xl': '2200px' },
    extend: {
      colors: {
        bg: v('bg'), panel: v('panel'), tile: v('tile'), well: v('well'), 'nav-active': v('nav-active'),
        line: v('line'), frame: v('frame'), 'frame-hi': v('frame-hi'),
        text: v('text'), 'text-2': v('text-2'), muted: v('text-muted'), phosphor: v('phosphor'), 'on-active': v('on-active'),
        xp: v('xp'), hp: v('hp'), mp: v('mp'), gold: v('gold'), warning: v('warning'), debuff: v('debuff'),
        str: v('stat-str'), agi: v('stat-agi'), vit: v('stat-vit'), int: v('stat-int'), foc: v('stat-foc'), cha: v('stat-cha'),
        common: v('rarity-common'), rare: v('rarity-rare'), epic: v('rarity-epic'), legendary: v('rarity-legendary'),
        'rank-e': v('rank-e'), paper: v('paper'), 'paper-edge': v('paper-edge'), ink: v('ink'),
      },
      fontFamily: {
        pixel: ['"Departure Mono"', '"JetBrains Mono"', 'monospace'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
        body: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        'px-s': 'var(--px-s)', 'px-m': 'var(--px-m)', 'px-l': 'var(--px-l)', 'px-xl': 'var(--px-xl)', 'px-xxl': 'var(--px-xxl)',
      },
      transitionDuration: { fast: '180ms', mid: '360ms', grand: '900ms' },
      transitionTimingFunction: { snap: 'cubic-bezier(.2,.8,.2,1)', drama: 'cubic-bezier(.65,0,.35,1)' },
    },
  },
  plugins: [],
};
