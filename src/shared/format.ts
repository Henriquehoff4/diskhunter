import { language, locale, t, type Message } from './i18n';

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

export function formatBytes(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  let amount = Math.abs(value);
  let unit = 0;
  while (amount >= 1024 && unit < UNITS.length - 1) {
    amount /= 1024;
    unit += 1;
  }
  if (unit > 0 && amount >= 999.5 && unit < UNITS.length - 1) {
    amount /= 1024;
    unit += 1;
  }
  const digits = unit === 0 || amount >= 100 ? 0 : amount >= 10 ? 1 : 2;
  return `${sign}${amount.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${UNITS[unit]}`;
}

export function formatDelta(value: number): string {
  return `${value >= 0 ? '+' : ''}${formatBytes(value)}`;
}

export function formatCount(value: number): string {
  return Math.round(value).toLocaleString(locale());
}

export function plural(value: number, one: string, many: string): string {
  return `${formatCount(value)} ${value === 1 ? one : many}`;
}

export function formatDate(unix: number): string {
  if (!unix) return '—';
  return new Date(unix * 1000).toLocaleDateString(locale(), { day: '2-digit', month: 'short', year: 'numeric' }).replace(/\. de /g, ' ').replace(/ de /g, ' ').replace('.', '');
}

export function formatDateTime(unix: number): string {
  if (!unix) return '—';
  return new Date(unix * 1000).toLocaleString(locale(), { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(/\. de /g, ' ').replace(/ de /g, ' ').replace('.', '');
}

export function formatRelative(unix: number, now = Date.now() / 1000): string {
  if (!unix) return '—';
  const seconds = Math.max(0, now - unix);
  if (seconds < 90) return t('just now');
  const minutes = seconds / 60;
  if (minutes < 60) return t('{0} min ago', Math.round(minutes));
  const hours = minutes / 60;
  if (hours < 24) return t('{0} h ago', Math.round(hours));
  const days = hours / 24;
  if (days < 45) return Math.round(days) === 1 ? t('1 day ago') : t('{0} days ago', Math.round(days));
  const months = days / 30.44;
  if (months < 18) return t('{0} months ago', Math.round(months));
  return t('{0} years ago', (days / 365.25).toLocaleString(locale(), { maximumFractionDigits: 1 }));
}

export function formatDuration(seconds: number): string {
  if (seconds < 1) return `${Math.round(seconds * 1000)} ms`;
  if (seconds < 60) return `${seconds.toLocaleString(locale(), { maximumFractionDigits: 1 })} s`;
  const minutes = Math.floor(seconds / 60);
  return t('{0} min {1} s', minutes, Math.round(seconds - minutes * 60));
}

function toDecimal(text: string, group: string, point: string): string {
  if (text.includes(point)) return text.split(group).join('').replace(point, '.');
  const parts = text.split(group);
  const grouped = parts.length > 1 && /^\d{1,3}$/.test(parts[0]) && parts.slice(1).every((part) => /^\d{3}$/.test(part));
  return grouped ? parts.join('') : text.replace(group, '.');
}

export function parseSize(text: string): number | undefined {
  const match = /^\s*([\d.,]+)\s*(b|kb|mb|gb|tb|k|m|g|t)?\s*$/i.exec(text);
  if (!match) return undefined;
  const raw = match[1];
  const value = Number(language() === 'pt-BR' ? toDecimal(raw, '.', ',') : toDecimal(raw, ',', '.'));
  if (!Number.isFinite(value)) return undefined;
  const unit = (match[2] ?? 'mb').toLowerCase()[0];
  const power = { b: 0, k: 1, m: 2, g: 3, t: 4 }[unit] ?? 2;
  return Math.round(value * 1024 ** power);
}

const CATEGORY_NAMES: Message[] = ['Others', 'Video', 'Images', 'Audio', 'Documents', 'Archives', 'Code', 'Programs', 'AI models'];
const AGE_NAMES: Message[] = ['Up to 30 days', '1 to 3 months', '3 to 12 months', '1 to 3 years', 'More than 3 years'];
const RISK_NAMES: Record<'low' | 'review' | 'caution', Message> = { low: 'Safe', review: 'Review first', caution: 'Careful' };

export const categoryName = (index: number): string => t(CATEGORY_NAMES[index]);
export const ageName = (index: number): string => t(AGE_NAMES[index]);
export const riskName = (risk: keyof typeof RISK_NAMES): string => t(RISK_NAMES[risk]);

export function winError(code: number): string {
  if (code === 5) return t('Access denied');
  if (code === 2 || code === 3) return t('Not found');
  if (code === 32) return t('In use by another program');
  if (code === 123) return t('Invalid name');
  if (code === 1920) return t('The system cannot access the file');
  if (code === -1) return t('Unexpected error while reading');
  return t('Windows error {0}', code);
}
