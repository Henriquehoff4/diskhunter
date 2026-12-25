import { useEffect, useState } from 'react';
import { ageName, categoryName, riskName, formatBytes, formatCount, formatDuration } from '../../shared/format';
import { FLAG, type QueryPage, type ScanSummary, type StatsPayload } from '../../shared/types';
import { CatDot, CategoryLegend, Icon, Notice, SegmentBar } from '../components/ui';
import { Treemap } from '../components/Treemap';
import { CATEGORY_COLORS, api, useApp } from '../state';
import { t } from '../../shared/i18n';

function headline(summary: ScanSummary): string {
  if (summary.isDrive && summary.volumeTotal > 0) {
    const used = summary.volumeTotal - summary.volumeFree;
    return t('{0} is {1}% full', summary.path.replace(/\\$/, ''), Math.round((used / summary.volumeTotal) * 100));
  }
  return t('{0} takes up {1}', summary.path, formatBytes(summary.alloc));
}

export function OverviewView() {
  const app = useApp();
  const summary = app.summary as ScanSummary;
  const [stats, setStats] = useState<StatsPayload | null>(null);
  const [topDirs, setTopDirs] = useState<QueryPage | null>(null);
  const [topFiles, setTopFiles] = useState<QueryPage | null>(null);

  useEffect(() => {
    void api.call<StatsPayload>('stats', { logical: app.logical }, 'stats').then(setStats).catch(() => undefined);
    void api.call<QueryPage>('query', { filter: { kind: 'dir', sort: 'size', logical: app.logical }, limit: 6 }).then(setTopDirs).catch(() => undefined);
    void api.call<QueryPage>('query', { filter: { kind: 'file', sort: 'size', logical: app.logical }, limit: 6 }).then(setTopFiles).catch(() => undefined);
  }, [app.version, app.logical]);

  const recs = app.cleanup?.items.filter((r) => r.action === 'trash').slice(0, 5) ?? [];
  const recMax = Math.max(1, ...recs.map((r) => r.bytes));
  const categories = stats ? [...stats.categories].sort((a, b) => b.bytes - a.bytes) : [];
  const unaccounted = summary.isDrive && summary.volumeTotal > 0 ? Math.max(0, summary.volumeTotal - summary.volumeFree - summary.alloc) : 0;
  const sizeKey = app.logical ? 'size' : 'alloc';
  const ageMax = stats ? Math.max(1, ...stats.ages.map((a) => a.bytes)) : 1;

  const segments = [
    ...categories.map((c) => ({ key: c.cat, value: c.bytes, color: CATEGORY_COLORS[c.cat], title: categoryName(c.cat) })),
    ...(unaccounted > 0 ? [{ key: 'sys', value: unaccounted, color: '#3a3a3e', title: t('Not accounted for') }] : []),
    ...(summary.isDrive ? [{ key: 'free', value: summary.volumeFree, color: '#212023', title: t('Free') }] : []),
  ];

  return (
    <div className="page">
      <div className="title-row">
        <div>
          <h1 className="page-title">{headline(summary)}</h1>
          <p className="page-lead">
            {app.cleanup === null ? t('Calculating what can be recovered') : app.cleanup.recoverable > 0 ? (
              <>{t('You can recover up to')} <strong className="num">{formatBytes(app.cleanup.recoverable)}</strong> {t('by reviewing the recommendations.')}</>
            ) : t('No obvious cleanup here.')}
          </p>
        </div>
        <div className="title-actions">
          <button type="button" className="button" onClick={() => void app.startScan(summary.path)}>{t('Scan again')}</button>
          <button type="button" className="button is-primary" onClick={() => app.go('cleanup')}>{t('See cleanup')}</button>
        </div>
      </div>

      {summary.cancelled && <Notice tone="warning">{t('The scan was cancelled. The numbers are incomplete and it is not used in the growth comparison.')}</Notice>}
      {summary.errors > 0 && (
        <Notice tone="warning" action={<button type="button" className="button" onClick={() => app.go('reports')}>{t('See list')}</button>}>
          {formatCount(summary.errors)} {summary.errors === 1 ? t('folder could not be read') : t('folders could not be read')} {t('for lack of permission. The real total may be larger.')}
        </Notice>
      )}

      <dl className="kpis">
        <div><dt>{app.logical ? t('Size') : t('On disk')}</dt><dd className="num">{formatBytes(app.logical ? summary.size : summary.alloc)}</dd></div>
        {summary.isDrive && <div><dt>{t('Free')}</dt><dd className="num">{formatBytes(summary.volumeFree)}</dd></div>}
        <div><dt>{t('Files')}</dt><dd className="num">{formatCount(summary.files)}</dd></div>
        <div><dt>{t('Scan time')}</dt><dd className="num">{formatDuration(summary.elapsed)}</dd></div>
        <div><dt>{t('Hard links')}</dt><dd className="num" title={t('Counted only once, the way Windows stores them.')}>{formatCount(summary.hardlinks)}</dd></div>
        {stats && stats.cloudCount > 0 && <div><dt>{t('Only in the cloud')}</dt><dd className="num" title={t('Files that do not take up this space on the disk.')}>{formatBytes(stats.cloud)}</dd></div>}
      </dl>

      {stats && (
        <section aria-label={t('Disk composition')}>
          <SegmentBar label={t('Composition of {0} by file type', summary.path)} segments={segments} />
          <CategoryLegend
            items={categories}
            onPick={(cat) => { app.setExplore({ kind: 'file', sort: 'size', cats: [cat] }); app.go('explore'); }}
          />
          {summary.isDrive && <p className="fine">{unaccounted > 0 ? t('Another {0} in use that the scan cannot see: NTFS metadata, restore points and folders without access. ', formatBytes(unaccounted)) : ''}{formatBytes(summary.volumeFree)} {t('free.')}</p>}
        </section>
      )}

      <div className="split-2-1">
        <section aria-labelledby="map-title" className="panel-plain">
          <div className="section-head">
            <h2 id="map-title" className="section-title">{t('Disk map')}</h2>
            <button type="button" className="link-button" onClick={() => app.openMap(0)}>{t('Open full map')}</button>
          </div>
          <div className="overview-map">
            <Treemap rootId={0} logical={app.logical} version={app.version} highlight={null} budget={1800} compact onZoom={(id) => app.openMap(id)} />
          </div>
        </section>
        <section aria-labelledby="rec-title" className="panel-plain">
          <div className="section-head">
            <h2 id="rec-title" className="section-title">{t('Recommended cleanup')}</h2>
            <button type="button" className="link-button" onClick={() => app.go('cleanup')}>{t('See all')}</button>
          </div>
          {app.cleanup === null ? <p className="muted">{t('Calculating')}</p> : recs.length === 0 ? <p className="muted">{t('Nothing to clean up in this scan.')}</p> : (
            <ul className="rank-list">
              {recs.map((rec) => (
                <li key={rec.id}>
                  <button type="button" className="rank-row" onClick={() => app.go('cleanup')}>
                    <span className="rank-name truncate">{rec.title}</span>
                    <span className="num">{formatBytes(rec.bytes)}</span>
                    <span className="rank-bar" aria-hidden="true"><span style={{ transform: `scaleX(${rec.bytes / recMax})` }} /></span>
                    <span className={`risk risk-${rec.risk}`}>{riskName(rec.risk)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="split-3">
        <section aria-labelledby="dirs-title">
          <div className="section-head"><h2 id="dirs-title" className="section-title">{t('Largest folders')}</h2><button type="button" className="link-button" onClick={() => { app.setExplore({ kind: 'dir', sort: 'size' }); app.go('explore'); }}>{t('See ranking')}</button></div>
          <ul className="mini-list">
            {topDirs?.items.map((item) => (
              <li key={item.id}>
                <button type="button" className="mini-row" onClick={() => app.openMap(item.id)} title={`${item.dir}\\${item.name}`}>
                  <Icon name="folder" size={14} /><span className="truncate">{item.name}</span><span className="num muted">{formatBytes(item[sizeKey])}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="files-title">
          <div className="section-head"><h2 id="files-title" className="section-title">{t('Largest files')}</h2><button type="button" className="link-button" onClick={() => { app.setExplore({ kind: 'file', sort: 'size' }); app.go('explore'); }}>{t('See ranking')}</button></div>
          <ul className="mini-list">
            {topFiles?.items.map((item) => (
              <li key={item.id}>
                <button type="button" className="mini-row" onClick={() => app.inspect(item.id)} title={`${item.dir}\\${item.name}`}>
                  {item.flags & FLAG.dir ? <Icon name="folder" size={14} /> : <CatDot cat={item.cat} />}<span className="truncate">{item.name}</span><span className="num muted">{formatBytes(item[sizeKey])}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="age-title">
          <h2 id="age-title" className="section-title">{t('Last change')}</h2>
          <ul className="age-list">
            {stats?.ages.map((age) => (
              <li key={age.bucket} title={t('{0} files', formatCount(age.count))}>
                <span>{ageName(age.bucket)}</span>
                <span className="age-track" aria-hidden="true"><span style={{ transform: `scaleX(${age.bytes / ageMax})` }} /></span>
                <span className="num muted">{formatBytes(age.bytes)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
