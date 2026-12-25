import { useEffect, useState } from 'react';
import { categoryName, formatBytes, formatCount, formatDateTime, formatRelative } from '../../shared/format';
import { FLAG, type NodeInfo, type PreviewInfo } from '../../shared/types';
import { api, errorText, useApp } from '../state';
import { Icon, IconButton } from './ui';
import { t } from '../../shared/i18n';

function Preview({ id }: { id: number }) {
  const [preview, setPreview] = useState<PreviewInfo | null>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    let alive = true;
    setPreview(null);
    setBroken(false);
    api.preview(id).then((value) => {
      if (alive) setPreview(value);
    }).catch(() => {
      if (alive) setPreview({ kind: 'none' });
    });
    return () => {
      alive = false;
    };
  }, [id]);
  if (!preview || preview.kind === 'none') {
    return preview?.reason ? <p className="preview-note">{preview.reason}</p> : null;
  }
  if (broken) {
    return preview.thumb ? <div className="preview"><img src={preview.thumb} alt={t('File thumbnail')} /></div> : <p className="preview-note">{t('This format cannot be previewed here.')}</p>;
  }
  if (preview.kind === 'video') {
    return (
      <div className="preview">
        <video src={preview.url} poster={preview.thumb} controls preload="metadata" onError={() => setBroken(true)} aria-label={t('Video preview')} />
      </div>
    );
  }
  return <div className="preview"><img src={preview.url ?? preview.thumb} alt={t('Image preview')} onError={() => setBroken(true)} /></div>;
}

export function Inspector({ id }: { id: number }) {
  const app = useApp();
  const [info, setInfo] = useState<NodeInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setError(null);
    api.call<NodeInfo[]>('node.info', { ids: [id] }).then(([value]) => {
      if (!alive) return;
      if (!value || value.gone) app.inspect(null);
      else setInfo(value);
    }).catch((e) => {
      if (alive) setError(errorText(e));
    });
    return () => {
      alive = false;
    };
  }, [id, app.version]);

  const close = (
    <IconButton icon="close" label={t('Close details')} onClick={() => app.inspect(null)} />
  );
  if (error) return <aside className="inspector" aria-label={t('Details')}><div className="inspector-head"><span />{close}</div><p className="danger-text">{error}</p></aside>;
  if (!info || info.id !== id) return <aside className="inspector" aria-label={t('Details')}><div className="inspector-head"><span className="skeleton" style={{ width: 160 }} />{close}</div></aside>;

  const isDir = (info.flags & FLAG.dir) !== 0;
  const marked = app.marked.has(id);
  const notes: string[] = [];
  if (info.flags & FLAG.hardlinkDup) notes.push(t('This file is a hard link to another path that was already counted. Deleting only this name frees no space.'));
  if (info.flags & FLAG.cloud) notes.push(t('The content is only in the cloud. DiskHunter does not open this file, to avoid triggering the download.'));
  if (info.flags & FLAG.link) notes.push(t('Link to another location. It is not followed in the scan and does not count towards the size.'));
  if (info.flags & FLAG.denied) notes.push(t('No permission to read the content. The real size may be larger.'));
  if (info.flags & FLAG.partial) notes.push(t('Only part of the content could be read.'));
  if (info.flags & FLAG.excluded) notes.push(t('Folder excluded from the scan in the settings.'));

  return (
    <aside className="inspector" aria-label={t('Details of {0}', info.name)}>
      <div className="inspector-head">
        <h2 className="inspector-name" title={info.name}>{info.name}</h2>
        {close}
      </div>
      {!isDir && <Preview id={id} />}
      <p className="inspector-path">{info.path}</p>
      <dl className="meta-list">
        <div><dt>{t('On disk')}</dt><dd className="num">{formatBytes(info.alloc)}</dd></div>
        <div><dt>{t('Size')}</dt><dd className="num">{formatBytes(info.size)}</dd></div>
        {isDir ? (
          <div><dt>{t('Files')}</dt><dd className="num">{formatCount(info.files)}</dd></div>
        ) : (
          <div><dt>{t('Type')}</dt><dd>{info.ext ? `.${info.ext}, ${categoryName(info.cat)}` : categoryName(info.cat)}</dd></div>
        )}
        <div><dt>{t('Modified')}</dt><dd title={formatDateTime(info.mtime)}>{formatRelative(info.mtime)}</dd></div>
      </dl>
      {notes.map((note) => <p key={note} className="inspector-note">{note}</p>)}
      <div className="inspector-actions">
        <button type="button" className="button" onClick={() => void api.reveal(id)}><Icon name="reveal" />{t('Show in File Explorer')}</button>
        <button
          type="button"
          className="button"
          onClick={() => void api.open(id).then((result) => {
            if (!result.ok && result.reason) app.toast(result.reason);
          })}
        >
          <Icon name="open" />{t('Open')}
        </button>
        <button
          type="button"
          className="button"
          onClick={() => void api.copyPath(id).then(() => app.toast(t('Path copied.')))}
        >
          <Icon name="copy" />{t('Copy path')}
        </button>
        {isDir && <button type="button" className="button" onClick={() => app.openMap(id)}><Icon name="map" />{t('See on the map')}</button>}
        {isDir && (
          <button type="button" className="button" onClick={() => { app.setExplore({ kind: 'file', sort: 'size', within: id }); app.go('explore'); }}>
            <Icon name="explore" />{t('Search inside')}
          </button>
        )}
        <button
          type="button"
          className={`button${marked ? ' is-on' : ''}`}
          aria-pressed={marked}
          onClick={() => (marked ? app.unmark([id]) : app.mark([{ id, name: info.name, bytes: info.alloc }]))}
        >
          <Icon name={marked ? 'check' : 'cleanup'} />{marked ? t('Marked for deletion') : t('Mark for deletion')}
        </button>
      </div>
    </aside>
  );
}
