import { locale, tr } from '../i18n';

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const downloadText = (text: string, name: string, type = 'text/plain') => downloadBlob(new Blob([text], { type: `${type};charset=utf-8` }), name);

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}

const formatters = { en: new Intl.RelativeTimeFormat('en', { numeric: 'auto' }), tr: new Intl.RelativeTimeFormat('tr', { numeric: 'auto' }) };

export function timeAgo(timestamp: number): string {
  const relative = formatters[locale()];
  const minutes = Math.round((timestamp - Date.now()) / 60_000);
  if (minutes > -1) return tr('just now');
  if (minutes > -60) return relative.format(minutes, 'minute');
  if (minutes > -1440) return relative.format(Math.round(minutes / 60), 'hour');
  if (minutes > -43200) return relative.format(Math.round(minutes / 1440), 'day');
  return new Date(timestamp).toLocaleDateString(locale(), { year: 'numeric', month: 'short', day: 'numeric' });
}
