import { ageName, categoryName, riskName, formatBytes, formatCount, formatDateTime, formatDate } from './format';
import type { CleanupPayload, DupPage, Item, ModelsPayload, ScanSummary, StatsPayload } from './types';
import { language, t } from './i18n';

export interface ReportData {
  generatedAt: number;
  summary: ScanSummary;
  stats: StatsPayload;
  topFiles: Item[];
  topDirs: Item[];
  cleanup: CleanupPayload;
  duplicates: DupPage | null;
  models: ModelsPayload;
}

const fullPath = (item: Item): string => (item.dir ? `${item.dir.replace(/\\$/, '')}\\${item.name}` : item.name);

export function escapeCsv(value: string | number): string {
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[",;\n\r]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function escapeHtml(value: string | number): string {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

// Excel expects the list separator of the system language.
const separator = (): string => (language() === 'pt-BR' ? ';' : ',');

function csvSection(title: string, header: string[], rows: (string | number)[][]): string {
  return [escapeCsv(title), header.map(escapeCsv).join(separator()), ...rows.map((row) => row.map(escapeCsv).join(separator()))].join('\r\n');
}

export function buildCsv(data: ReportData): string {
  const sections = [
    csvSection(t('Summary'), [t('Item'), t('Value')], [
      [t('Location'), data.summary.path],
      [t('On disk (bytes)'), data.summary.alloc],
      [t('Logical size (bytes)'), data.summary.size],
      [t('Files'), data.summary.files],
      [t('No access'), data.summary.errors],
      [t('Scan completed'), data.summary.cancelled ? t('no, cancelled') : t('yes')],
    ]),
    csvSection(t('Largest files'), [t('Path'), t('On disk (bytes)'), t('Modified')], data.topFiles.map((f) => [fullPath(f), f.alloc, formatDate(f.mtime)])),
    csvSection(t('Largest folders'), [t('Path'), t('On disk (bytes)'), t('Files')], data.topDirs.map((f) => [fullPath(f), f.alloc, f.files])),
    csvSection(t('File types'), [t('Category'), t('On disk (bytes)'), t('Files')], data.stats.categories.map((c) => [categoryName(c.cat), c.bytes, c.count])),
    csvSection(t('Cleanup recommendations'), [t('Recommendation'), t('Risk'), t('Estimate (bytes)'), t('Items')], data.cleanup.items.map((r) => [r.title, riskName(r.risk), r.bytes, r.count])),
    csvSection(t('AI models'), [t('Name'), t('Format'), t('Size (bytes)'), t('Path')], data.models.items.map((m) => [m.name, m.format, m.size, m.path])),
  ];
  if (data.duplicates) {
    sections.push(csvSection(t('Duplicates'), [t('SHA-256 hash'), t('Size (bytes)'), t('Path')], data.duplicates.items.flatMap((g) => g.files.map((f) => [g.hash, g.size, fullPath(f)]))));
  }
  return `﻿${sections.join('\r\n\r\n')}\r\n`;
}

export function buildJson(data: ReportData): string {
  return JSON.stringify(data, null, 2);
}

function table(headers: string[], rows: string[][], numeric: number[] = []): string {
  if (rows.length === 0) return `<p class="empty">${escapeHtml(t('Nothing found.'))}</p>`;
  const head = headers.map((h, i) => `<th${numeric.includes(i) ? ' class="n"' : ''}>${escapeHtml(h)}</th>`).join('');
  const body = rows.map((row) => `<tr>${row.map((c, i) => `<td${numeric.includes(i) ? ' class="n"' : ''}>${escapeHtml(c)}</td>`).join('')}</tr>`).join('');
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

const h2 = (text: string): string => `<h2>${escapeHtml(text)}</h2>`;
const figure = (label: string, value: string): string => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`;

export function buildHtml(data: ReportData): string {
  const { summary } = data;
  const css = `body{margin:0 auto;max-width:1040px;padding:40px 32px;background:#171719;color:#fff;font:14px/1.5 "Segoe UI",system-ui,sans-serif}h1{font-size:26px;font-weight:600;margin:0 0 4px}h2{font-size:18px;font-weight:600;margin:40px 0 12px}p{color:#bdbdc0;margin:0}.lead{margin-bottom:24px}dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:16px;margin:24px 0}dt{color:#8a8c92;font-size:12px}dd{margin:0;font-size:20px;font-variant-numeric:tabular-nums}table{width:100%;border-collapse:collapse;table-layout:fixed}th{color:#8a8c92;font-weight:500;text-align:left;padding:6px 8px;border-bottom:1px solid #3a3a3e}td{padding:6px 8px;border-bottom:1px solid #222224;word-break:break-all;vertical-align:top}.n{text-align:right;font-variant-numeric:tabular-nums;width:120px;word-break:normal}.empty{color:#8a8c92}@media print{body{background:#fff;color:#000}p,dt,th{color:#444}td,th{border-color:#ccc}}`;
  const parts = [
    `<!doctype html><html lang="${language()}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${escapeHtml(`DiskHunter: ${summary.path}`)}</title><style>${css}</style></head><body>`,
    `<h1>${escapeHtml(t('DiskHunter report'))}</h1><p class="lead">${escapeHtml(t('{0}, generated on {1}.', summary.path, formatDateTime(data.generatedAt)))}${summary.cancelled ? ` ${escapeHtml(t('The scan was cancelled; the numbers are incomplete.'))}` : ''}</p>`,
    '<dl>',
    figure(t('On disk'), formatBytes(summary.alloc)),
    figure(t('Files'), formatCount(summary.files)),
    figure(t('Recoverable (estimate)'), formatBytes(data.cleanup.recoverable)),
    data.duplicates ? figure(t('In duplicates'), formatBytes(data.duplicates.wasted)) : '',
    figure(t('Folders without access'), formatCount(summary.errors)),
    '</dl>',
    h2(t('Cleanup recommendations')),
    table([t('Recommendation'), t('Risk'), t('Items'), t('Estimate')], data.cleanup.items.map((r) => [r.title, riskName(r.risk), formatCount(r.count), formatBytes(r.bytes)]), [2, 3]),
    h2(t('Largest files')),
    table([t('Path'), t('Modified'), t('On disk')], data.topFiles.map((f) => [fullPath(f), formatDate(f.mtime), formatBytes(f.alloc)]), [2]),
    h2(t('Largest folders')),
    table([t('Path'), t('Files'), t('On disk')], data.topDirs.map((f) => [fullPath(f), formatCount(f.files), formatBytes(f.alloc)]), [1, 2]),
    h2(t('File types')),
    table([t('Category'), t('Files'), t('On disk')], [...data.stats.categories].sort((a, b) => b.bytes - a.bytes).map((c) => [categoryName(c.cat), formatCount(c.count), formatBytes(c.bytes)]), [1, 2]),
    h2(t('Age of the files')),
    table([t('Last change'), t('Files'), t('On disk')], data.stats.ages.map((a) => [ageName(a.bucket), formatCount(a.count), formatBytes(a.bytes)]), [1, 2]),
    h2(t('AI models')),
    table([t('Model'), t('Format'), t('Path'), t('Size')], data.models.items.map((m) => [m.name, m.format, m.path, formatBytes(m.size)]), [3]),
  ];
  if (data.duplicates) {
    parts.push(h2(t('Duplicates confirmed byte by byte')));
    parts.push(table([t('Path'), 'SHA-256', t('Size')], data.duplicates.items.flatMap((g) => g.files.map((f) => [fullPath(f), g.hash.slice(0, 16), formatBytes(g.size)])), [2]));
  }
  parts.push('</body></html>');
  return parts.join('');
}
