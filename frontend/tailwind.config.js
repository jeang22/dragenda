import colors from 'tailwindcss/colors';
import plugin from 'tailwindcss/plugin';

/** @type {import('tailwindcss').Config} */

// Paletas guiadas por tokens CSS (canais RGB), definidos em src/index.css (:root)
// e redefinidos por perfil em src/agenda/profile/theme.css.
// `slate` = neutros do tema, `indigo`/`brand` = cor de ação do tema.
const ramp = (prefix) =>
  Object.fromEntries(
    [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((k) => [k, `rgb(var(--${prefix}-${k}) / <alpha-value>)`])
  );

// Famílias de cor "soltas" usadas nas páginas. Fora dos temas do painel (site público, totem) valem as cores
// originais do Tailwind; dentro dos temas, cada família aponta para uma paleta semântica
// (--ok sucesso, --bad perigo, --warn aviso, --b marca, --n neutro), que o modo escuro redefine.
const FAMILY_TO_TOKEN = {
  emerald: 'ok', green: 'ok', teal: 'ok', lime: 'ok',
  rose: 'bad', red: 'bad', pink: 'bad',
  amber: 'warn', yellow: 'warn', orange: 'warn',
  blue: 'b', sky: 'b', cyan: 'b', violet: 'b', purple: 'b', fuchsia: 'b',
  gray: 'n',
};
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ');
const familyColors = Object.fromEntries(
  Object.keys(FAMILY_TO_TOKEN).map((name) => [name, Object.fromEntries(SHADES.map((k) => [k, `rgb(var(--c-${name}-${k}) / <alpha-value>)`]))])
);
const paletteBase = plugin(({ addBase }) => {
  const defaults = {};
  const themed = {};
  for (const [name, token] of Object.entries(FAMILY_TO_TOKEN)) {
    for (const k of SHADES) {
      defaults[`--c-${name}-${k}`] = hexToRgb(colors[name][k]);
      themed[`--c-${name}-${k}`] = `var(--${token}-${k})`;
    }
  }
  addBase({ ':root': defaults, ':is(.agenda-theme, .studio-theme, .barber-theme)': themed });
});

const brand = { ...ramp('b'), DEFAULT: 'rgb(var(--b-600) / <alpha-value>)', on: 'rgb(var(--b-on) / <alpha-value>)' };

export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        ...familyColors,
        slate: ramp('n'),
        indigo: ramp('b'),
        brand,
        primary: {
          DEFAULT: 'var(--primary-color, #2563eb)',
          hover: 'var(--secondary-color, #1d4ed8)',
          light: 'var(--accent-color, #3b82f6)',
          dark: 'var(--secondary-color, #1d4ed8)'
        },
        secondary: {
          DEFAULT: '#64748B',
          hover: '#475569',
          light: '#F1F5F9'
        },
        success: {
          DEFAULT: '#10B981',
          hover: '#059669',
          light: '#D1FAE5'
        },
        danger: {
          DEFAULT: '#EF4444',
          hover: '#DC2626',
          light: '#FEE2E2'
        },
        warning: {
          DEFAULT: '#F59E0B',
          hover: '#D97706',
          light: '#FEF3C7'
        },
        info: {
          DEFAULT: '#3B82F6',
          hover: '#2563EB',
          light: '#DBEAFE'
        },
        sidebar: {
          bg: 'var(--sidebar-bg-color, #111827)',
          text: 'var(--sidebar-text-color, #f3f4f6)',
          hover: '#1f2937',
          active: 'var(--primary-color, #2563eb)'
        }
      },
      fontFamily: {
        sans: ['Geist', 'system-ui', '-apple-system', '"Segoe UI"', 'sans-serif'],
      },
      boxShadow: {
        overlay: '0 16px 40px -12px rgb(var(--n-950) / 0.22), 0 2px 6px rgb(var(--n-950) / 0.06)',
        raised: '0 1px 2px rgb(var(--n-950) / 0.06)',
      },
      animation: {
        'slide-up': 'slideUp 0.22s cubic-bezier(.2,.8,.2,1)',
        'fade-in': 'fadeIn 0.16s ease-out',
        'sheet-in': 'sheetIn 0.24s cubic-bezier(.2,.8,.2,1)',
        'pop-in': 'popIn 0.18s cubic-bezier(.2,.8,.2,1)',
      },
      keyframes: {
        slideUp: {
          '0%': { transform: 'translateY(100%)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' }
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' }
        },
        sheetIn: {
          '0%': { transform: 'translateY(24px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' }
        },
        popIn: {
          '0%': { transform: 'scale(.98)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' }
        }
      }
    }
  },
  plugins: [paletteBase],
};
