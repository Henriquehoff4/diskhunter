import { useEffect, useState } from 'react';
import { formatBytes, formatCount, formatDateTime, winError } from '../../shared/format';
import type { AppInfo, HistoryEntry, ReportFormat, ScanErrorsPage } from '../../shared/types';
import { Notice } from '../components/ui';
import { api, errorText, useApp } from '../state';
import { t } from '../../shared/i18n';

const FORMATS: { format: ReportFormat; title: string; text: string }[] = [
  { format: 'html', title: t('HTML page'), text: t('To read, print or send to someone.') },
  { format: 'csv', title: t('CSV spreadsheet'), text: t('Opens in Excel, with the right separator and accents.') },
  { format: 'json', title: 'JSON', text: t('For scripts and automation.') },
];

export function ReportsView() {
  const app = useApp();
  const [busy, setBusy] = useState<ReportFormat | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [errors, setErrors] = useState<ScanErrorsPage | null>(null);
  const [info, setInfo] = useState<AppInfo | null>(null);

  useEffect(() => {
    void api.history().then(setHistory);
    void api.info().then(setInfo);
    if (app.summary) void api.call<ScanErrorsPage>('scan.errors', { limit: 200 }).then(setErrors).catch(() => undefined);
  }, [app.version, app.summary]);

  const run = async (format: ReportFormat) => {
    setBusy(format);
    setError(null);
    setLast(null);
    try {
      const result = await api.exportReport(format);
      if (result) {
        setLast(result.path);
        app.toast(t('Report saved.'));
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="page">
      <div className="title-row">
        <div>
          <h1 className="page-title">{t('Reports')}</h1>
          <p className="page-lead">{t('Brings together the summary, the largest files and folders, the types, the recommendations, the AI models and the duplicates found.')}</p>
        </div>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {last && <Notice>{t('Saved to')} {last}</Notice>}
      <section aria-labelledby="export-title">
        <h2 id="export-title" className="section-title">{t('Export the current scan')}</h2>
        {!app.summary ? <p className="muted">{t('Scan something to export.')}</p> : (
          <ul className="export-list">
            {FORMATS.map((item) => (
              <li key={item.format}>
                <span><strong>{item.title}</strong><span className="muted"> {item.text}</span></span>
                <button type="button" className="button" disabled={busy !== null} onClick={() => void run(item.format)}>{busy === item.format ? t('Generating') : t('Export')}</button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {errors && errors.total > 0 && (
        <section aria-labelledby="denied-title">
          <div className="section-head">
            <h2 id="denied-title" className="section-title">{formatCount(errors.total)} {errors.total === 1 ? t('folder without access') : t('folders without access')}</h2>
            {info && !info.isAdmin && (
              <button type="button" className="button" onClick={() => void api.relaunchAsAdmin().then((result) => { if (!result.ok && result.reason) app.toast(result.reason, 'error'); })}>
                {t('Open as administrator')}
              </button>
            )}
          </div>
          <ul className="plain-list">
            {errors.items.map((item) => <li key={item.path}><span className="truncate-start" title={item.path}><bdi>{item.path}</bdi></span><span className="muted">{winError(item.code)}</span></li>)}
          </ul>
          {errors.total > errors.items.length && <p className="fine">{t('Showing the first')} {formatCount(errors.items.length)}.</p>}
        </section>
      )}
      <section aria-labelledby="history-title">
        <h2 id="history-title" className="section-title">{t('Deletion history')}</h2>
        {history.length === 0 ? <p className="muted">{t('DiskHunter has not deleted anything yet.')}</p> : (
          <ul className="plain-list history-list">
            {history.slice(0, 200).map((entry, index) => (
              <li key={`${entry.time}${index}`}>
                <span className="truncate-start" title={entry.path}><bdi>{entry.path}</bdi></span>
                <span className="num muted">{formatBytes(entry.bytes)}</span>
                <span className={entry.ok ? 'muted' : 'danger-text'} title={entry.reason}>{entry.ok ? (entry.action === 'trash' ? t('Recycle Bin') : t('Permanent')) : t('Failed')}</span>
                <span className="muted">{formatDateTime(entry.time)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
