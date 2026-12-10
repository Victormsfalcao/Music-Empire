const MONTH_NAMES = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
];

const FULL_MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export function formatCurrency(value: number): string {
  const abs = Math.abs(value);
  const formatted = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(abs);
  return value < 0 ? `-${formatted}` : formatted;
}

export function formatCompactNumber(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toLocaleString('pt-BR');
}

export function formatMonthYear(year: number, month: number, full = false): string {
  const list = full ? FULL_MONTH_NAMES : MONTH_NAMES;
  const label = list[Math.max(0, Math.min(11, month - 1))] || 'Jan';
  return `${label} ${year}`;
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const COVER_PRESETS = [
  {
    label: 'Neon Noir',
    url: '/src/assets/images/album_cover_neon_noir_1796931289841.jpg',
  },
  {
    label: 'Urban Gold',
    url: '/src/assets/images/album_cover_urban_gold_1796931290614.jpg',
  },
  {
    label: 'Analog Stage',
    url: '/src/assets/images/album_cover_rock_analog_1796931290646.jpg',
  },
];

export const GENRE_OPTIONS = [
  'Pop',
  'Hip-Hop/Rap',
  'R&B',
  'Rock',
  'Eletrônica',
  'Funk',
  'MPB',
  'Sertanejo',
  'Indie',
  'Latin',
  'Afrobeats',
];
