import { useEffect, useRef, useState } from 'react';
import { formatBytes, formatCount, plural } from '../../shared/format';
import type { DeleteOutcome, DeletePlan, DeleteProgress } from '../../shared/types';
import { api, errorText, useApp } from '../state';
import { Icon, Notice } from './ui';
import { t } from '../../shared/i18n';

export function ReviewDialog() {
  const app = useApp();
  const dialog = useRef<HTMLDialogElement>(null);
  const [plan, setPlan] = useState<DeletePlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [typed, setTyped] = useState('');
  const [progress, setProgress] = useState<DeleteProgress | null>(null);
  const [outcome, setOutcome] = useState<DeleteOutcome | null>(null);
  const [running, setRunning] = useState(false);

  const buildPlan = (ids: number[], keep: Record<number, number>, permanent: boolean) => {
    setPlan(null);
    setError(null);
    setConfirmed(false);
    setTyped('');
    api.planDelete({ ids, keep, permanent }).then(setPlan).catch((e) => setError(errorText(e)));
  };

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (app.reviewOpen) {
      if (!element.open) element.showModal();
      setOutcome(null);
      const items = [...app.marked.values()];
      const keep: Record<number, number> = {};
      for (const item of items) if (item.keep !== undefined) keep[item.id] = item.keep;
      buildPlan(items.map((item) => item.id), keep, false);
    } else if (element.open) {
      element.close();
    }
  }, [app.reviewOpen]);

  useEffect(() => api.onDeleteProgress(setProgress), []);

  const run = async () => {
    if (!plan) return;
    setRunning(true);
    setError(null);
    try {
      const result = await api.runDelete(plan.token);
      setOutcome(result);
      setPlan(null);
      const failedIds = new Set(result.failed.map((f) => f.id));
      if (result.moved > 0) {
        app.unmark(plan.entries.filter((e) => e.status === 'ok' && !failedIds.has(e.id)).map((e) => e.id));
        await app.bump();
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setRunning(false);
      setProgress(null);
    }
  };

  const close = () => app.setReviewOpen(false);
  const permanent = plan?.permanent ?? false;
  const canRun = plan !== null && plan.allowed > 0 && !running && (permanent ? typed.trim().toUpperCase() === t('DELETE') : confirmed);

  return (
    <dialog ref={dialog} className="dialog review" aria-labelledby="review-title" onCancel={(event) => { event.preventDefault(); if (!running) close(); }}>
      <div className="dialog-head">
        <h2 id="review-title">{outcome ? t('Result') : permanent ? t('Delete permanently') : t('Review before deleting')}</h2>
        <button type="button" className="icon-button" onClick={close} disabled={running} aria-label={t('Close')}><Icon name="close" /></button>
      </div>

      {error && <Notice tone="error">{error}</Notice>}
      {!plan && !outcome && !error && <p className="muted">{t('Checking each item')}</p>}

      {plan && !running && (
        <>
          <p className="review-lead">
            {plan.allowed > 0 ? (
              <><strong className="num">{plural(plan.allowed, t('item'), t('items'))}</strong> {t('totaling')} <strong className="num">{formatBytes(plan.bytes)}</strong> {permanent ? t('will be deleted without going to the Recycle Bin.') : t('will go to the Recycle Bin.')}</>
            ) : t('No item in the selection can be deleted.')}
            {plan.refused > 0 && <> {plural(plan.refused, t('item was refused'), t('items were refused'))} {t('by the protection.')}</>}
          </p>
          {!permanent && plan.allowed > 0 && <p className="muted">{t('The space only comes back after you empty the Recycle Bin. Until then, you can restore any item.')}</p>}
          <ul className="review-list">
            {plan.entries.slice(0, 500).map((entry) => (
              <li key={entry.id} className={entry.status === 'refused' ? 'is-refused' : ''}>
                <Icon name={entry.isDir ? 'folder' : 'file'} size={14} />
                <span className="review-path">
                  <span className="truncate" title={entry.path}>{entry.path || entry.name}</span>
                  {entry.reason && <span className="review-reason">{entry.reason}</span>}
                </span>
                <span className="num muted">{entry.status === 'ok' ? formatBytes(entry.bytes) : t('refused')}</span>
              </li>
            ))}
          </ul>
          {plan.entries.length > 500 && <p className="muted">{t('And {0} more items.', formatCount(plan.entries.length - 500))}</p>}
          {plan.allowed > 0 && (permanent ? (
            <label className="field">
              <span>{t('Type DELETE to confirm. This cannot be undone.')}</span>
              <input className="input" value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" spellCheck={false} />
            </label>
          ) : (
            <label className="check-line">
              <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
              <span>{t('I reviewed the list and want to move these items to the Recycle Bin')}</span>
            </label>
          ))}
          <div className="dialog-actions">
            <button type="button" className="button" onClick={close}>{t('Go back without deleting')}</button>
            <button type="button" className={permanent ? 'button is-danger' : 'button is-primary'} disabled={!canRun} onClick={() => void run()}>
              {permanent ? t('Delete permanently') : t('Move {0} to the Recycle Bin', plural(plan.allowed, t('item'), t('items')))}
            </button>
          </div>
        </>
      )}

      {running && (
        <div className="review-progress" role="status">
          <p>{progress ? t('{0} of {1}', formatCount(progress.done), formatCount(progress.total)) : t('Starting')}</p>
          <div className="progress-track"><span style={{ transform: `scaleX(${progress && progress.total ? progress.done / progress.total : 0})` }} /></div>
          <p className="muted truncate">{progress?.current}</p>
          <div className="dialog-actions"><button type="button" className="button" onClick={() => void api.cancelDelete()}>{t('Stop after the current item')}</button></div>
        </div>
      )}

      {outcome && (
        <>
          <p className="review-lead">
            {outcome.moved > 0
              ? <><strong className="num">{plural(outcome.moved, t('item'), t('items'))}</strong> {outcome.permanent ? t('deleted') : t('in the Recycle Bin')}{t(', totaling')} <strong className="num">{formatBytes(outcome.bytes)}</strong>.</>
              : t('No item was deleted.')}
            {outcome.cancelled && t(' The operation was interrupted.')}
          </p>
          {outcome.failed.length > 0 && (
            <>
              <p>{plural(outcome.failed.length, t('item was not deleted and is still on the disk:'), t('items were not deleted and are still on the disk:'))}</p>
              <ul className="review-list">
                {outcome.failed.slice(0, 200).map((item) => (
                  <li key={item.id} className="is-refused">
                    <Icon name="warning" size={14} />
                    <span className="review-path"><span className="truncate" title={item.path}>{item.path}</span><span className="review-reason">{item.reason}</span></span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="dialog-actions">
            {!outcome.permanent && outcome.moved > 0 && <button type="button" className="button" onClick={() => void api.openRecycleBin()}>{t('Open the Recycle Bin')}</button>}
            {!outcome.permanent && outcome.failed.length > 0 && (
              <button
                type="button"
                className="button is-danger-outline"
                onClick={() => {
                  const ids = outcome.failed.map((f) => f.id);
                  const keep: Record<number, number> = {};
                  for (const id of ids) {
                    const marked = app.marked.get(id);
                    if (marked?.keep !== undefined) keep[id] = marked.keep;
                  }
                  setOutcome(null);
                  buildPlan(ids, keep, true);
                }}
              >
                {t('Delete without using the Recycle Bin')}
              </button>
            )}
            <button type="button" className="button is-primary" onClick={close}>{t('Done')}</button>
          </div>
        </>
      )}
    </dialog>
  );
}
