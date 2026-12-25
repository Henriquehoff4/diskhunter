import { useEffect, useState } from 'react';
import { formatBytes, formatCount, formatDate, formatDuration, plural } from '../../shared/format';
import type { DupGroup, DupPage, Item } from '../../shared/types';
import { Empty, IconButton, Notice } from '../components/ui';
import { api, errorText, itemPath, useApp } from '../state';
import { t } from '../../shared/i18n';

const STAGES = { group: t('Grouping by size'), partial: t('Comparing parts of the files'), hash: t('Calculating SHA-256'), verify: t('Checking byte by byte') };
const PAGE = 100;

type Strategy = 'oldest' | 'newest' | 'shortest';

function chooseKeeper(files: Item[], strategy: Strategy): Item {
  const sorted = [...files];
  if (strategy === 'oldest') sorted.sort((a, b) => a.mtime - b.mtime);
  else if (strategy === 'newest') sorted.sort((a, b) => b.mtime - a.mtime);
  else sorted.sort((a, b) => itemPath(a).length - itemPath(b).length);
  return sorted[0];
}

function GroupCard({ group }: { group: DupGroup }) {
  const app = useApp();
  const remark = (selected: Set<number>) => {
    const keeper = group.files.find((file) => !selected.has(file.id));
    if (!keeper) return;
    app.unmark(group.files.map((file) => file.id));
    app.mark(group.files.filter((file) => selected.has(file.id)).map((file) => ({ id: file.id, name: file.name, bytes: file.alloc, keep: keeper.id })));
  };
  return (
    <li className="dup-group">
      <div className="dup-head">
        <strong className="num">{plural(group.files.length, t('copy'), t('copies'))}</strong>
        <span className="num muted">{formatBytes(group.size)} {t('each')}</span>
        <span className="num">{formatBytes(group.wasted)} {t('to recover')}</span>
        <span className="dup-hash muted" title={`SHA-256 ${group.hash}`}>SHA-256 {group.hash.slice(0, 12)}</span>
      </div>
      <ul className="dup-files">
        {group.files.map((file) => {
          const marked = app.marked.has(file.id);
          const others = group.files.filter((other) => other.id !== file.id && !app.marked.has(other.id));
          const blocked = !marked && others.length === 0;
          return (
            <li key={file.id} className={marked ? 'is-marked' : ''}>
              <input
                type="checkbox"
                checked={marked}
                disabled={blocked}
                aria-label={t('Mark {0} for deletion', itemPath(file))}
                title={blocked ? t('At least one copy has to stay.') : undefined}
                onChange={() => {
                  const selected = new Set(group.files.filter((other) => app.marked.has(other.id)).map((other) => other.id));
                  if (marked) selected.delete(file.id);
                  else selected.add(file.id);
                  remark(selected);
                }}
              />
              <button type="button" className="dup-path" onClick={() => app.inspect(file.id)} title={itemPath(file)}>
                <span className="truncate-start"><bdi>{itemPath(file)}</bdi></span>
              </button>
              <span className="muted num">{formatDate(file.mtime)}</span>
              <span className={marked ? 'dup-state is-out' : 'dup-state'}>{marked ? t('Goes') : t('Stays')}</span>
              <IconButton icon="reveal" label={t('Show in File Explorer')} onClick={() => void api.reveal(file.id)} />
            </li>
          );
        })}
      </ul>
    </li>
  );
}

export function DuplicatesView() {
  const app = useApp();
  const [page, setPage] = useState<DupPage | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [minSize, setMinSize] = useState(String(app.settings.dupMinMB));
  const [includeSystem, setIncludeSystem] = useState(app.settings.dupIncludeSystem);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (app.dupRunning) return;
    void api.call<DupPage | null>('dups.page', { limit }).then(setPage).catch((e) => setError(errorText(e)));
  }, [app.dupRunning, app.dupSummary, app.version, limit]);

  const start = async () => {
    setError(null);
    setPage(null);
    const mb = Math.max(0, Number(minSize.replace(',', '.')) || 0);
    await app.updateSettings({ dupMinMB: mb, dupIncludeSystem: includeSystem });
    try {
      await api.call('dups.start', { minSize: Math.max(1, Math.round(mb * 1048576)), includeSystem });
    } catch (e) {
      setError(errorText(e));
    }
  };

  const applyStrategy = (strategy: Strategy) => {
    if (!page) return;
    const marks = page.items.flatMap((group) => {
      if (group.files.length < 2) return [];
      const keeper = chooseKeeper(group.files, strategy);
      return group.files.filter((file) => file.id !== keeper.id).map((file) => ({ id: file.id, name: file.name, bytes: file.alloc, keep: keeper.id }));
    });
    app.unmark(page.items.flatMap((group) => group.files.map((file) => file.id)));
    app.mark(marks);
  };

  const progress = app.dupProgress;
  const ratio = progress && progress.bytesTotal > 0 ? Math.min(1, progress.bytesDone / progress.bytesTotal) : 0;

  return (
    <div className="page">
      <div className="title-row">
        <div>
          <h1 className="page-title">{page && page.wasted > 0 ? <>{t('Duplicates take up')} <span className="num">{formatBytes(page.wasted)}</span> {t('for nothing')}</> : t('Duplicates')}</h1>
          <p className="page-lead">{t('Only files with the same size, the same SHA-256 and content checked byte by byte are listed here. Hard links and cloud-only files are left out.')}</p>
        </div>
      </div>

      <form className="dup-form" onSubmit={(event) => { event.preventDefault(); void start(); }}>
        <label className="field field-small">
          <span>{t('Minimum size (MB)')}</span>
          <input className="input num" inputMode="decimal" value={minSize} onChange={(event) => setMinSize(event.target.value)} disabled={app.dupRunning} />
        </label>
        <label className="check-line">
          <input type="checkbox" checked={includeSystem} onChange={(event) => setIncludeSystem(event.target.checked)} disabled={app.dupRunning} />
          <span>{t('Include system folders (Windows, Program Files)')}</span>
        </label>
        {app.dupRunning ? (
          <button type="button" className="button" onClick={() => void api.call('dups.cancel')}>{t('Cancel search')}</button>
        ) : (
          <button type="submit" className="button is-primary">{page ? t('Search again') : t('Search for duplicates')}</button>
        )}
      </form>

      {error && <Notice tone="error">{error}</Notice>}
      {app.dupError && <Notice tone="error">{app.dupError}</Notice>}

      {app.dupRunning && (
        <div className="dup-progress" role="status">
          <p>{progress ? STAGES[progress.stage] : t('Starting')}{progress && progress.groups > 0 ? `, ${plural(progress.groups, t('confirmed group'), t('confirmed groups'))}` : ''}</p>
          <div className="progress-track"><span style={{ transform: `scaleX(${ratio})` }} /></div>
          {progress && <p className="muted num">{formatBytes(progress.bytesDone)} {t('of')} {formatBytes(progress.bytesTotal)}, {plural(progress.candidates, t('candidate file'), t('candidate files'))}</p>}
        </div>
      )}

      {page && !app.dupRunning && (
        <>
          {page.cancelled && <Notice tone="warning">{t('The search was cancelled. The list may be incomplete.')}</Notice>}
          {page.skipped > 0 && <Notice tone="warning">{plural(page.skipped, t('file could not be read and was left'), t('files could not be read and were left'))} {t('out, or changed during the search.')}</Notice>}
          {page.items.length === 0 ? (
            <Empty title={t('No duplicates found')}>{formatCount(page.scanned)} {t('candidate files were checked in')} {formatDuration(page.elapsed)}.</Empty>
          ) : (
            <>
              <div className="dup-toolbar">
                <span className="muted num">{plural(page.groups, t('group'), t('groups'))}{t(', checked in')} {formatDuration(page.elapsed)}</span>
                <span className="dup-actions">
                  <span className="muted">{t('Select automatically, keeping the')}</span>
                  <button type="button" className="button" onClick={() => applyStrategy('oldest')}>{t('oldest')}</button>
                  <button type="button" className="button" onClick={() => applyStrategy('newest')}>{t('newest')}</button>
                  <button type="button" className="button" onClick={() => applyStrategy('shortest')}>{t('one with the shortest path')}</button>
                </span>
              </div>
              <ul className="dup-list">
                {page.items.map((group) => <GroupCard key={group.hash + group.files[0]?.id} group={group} />)}
              </ul>
              {page.groups > limit && <button type="button" className="button" onClick={() => setLimit(limit + PAGE)}>{t('Show more groups')}</button>}
            </>
          )}
        </>
      )}
    </div>
  );
}
