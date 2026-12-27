import type { Config } from 'tailwindcss';
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: { extend: { colors: { ink: '#172033', muted: '#778198', line: '#E9ECF2', brand: '#6258E8', canvas: '#F7F8FC' }, boxShadow: { soft: '0 8px 30px rgba(22, 34, 58, .045)' } } },
  plugins: []
};
export default config;
