import { useEffect, useState } from 'react';
import type { AppInfo } from '../../shared/types';
import { IconButton } from '../components/ui';
import { api, useApp } from '../state';
import { t } from '../../shared/i18n';

function NumberField({ label, value, onCommit, hint }: { label: string; value: number; onCommit: (value: number) => void; hint: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <label className="field">
      <span>{label}</span>
      <input
        className="input num"
        inputMode="numeric"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          const parsed = Number(text);
          if (Number.isFinite(parsed) && parsed > 0) onCommit(parsed);
          else setText(String(value));
        }}
      />
      <span className="fine">{hint}</span>
    </label>
  );
}

export function SettingsView() {
  const app = useApp();
  const { settings } = app;
  const [info, setInfo] = useState<AppInfo | null>(null);
  useEffect(() => {
    void api.info().then(setInfo);
  }, []);

  const addExclude = async () => {
    const folder = await api.pickFolder();
    if (folder && !settings.excludes.includes(folder)) await app.updateSettings({ excludes: [...settings.excludes, folder] });
  };

  return (
    <div className="page settings">
      <h1 className="page-title">{t('Settings')}</h1>
      <section className="settings-row">
        <div><h2 className="section-title">{t('Size measure')}</h2><p className="muted">{t('On disk is the space actually taken up. Size is the nominal value, which counts cloud-only files and ignores compression.')}</p></div>
        <div className="settings-panel">
          <label className="check-line"><input type="radio" name="metric" checked={settings.metric === 'alloc'} onChange={() => void app.updateSettings({ metric: 'alloc' })} /><span>{t('On disk')}</span></label>
          <label className="check-line"><input type="radio" name="metric" checked={settings.metric === 'size'} onChange={() => void app.updateSettings({ metric: 'size' })} /><span>{t('Size')}</span></label>
        </div>
      </section>
      <section className="settings-row">
        <div><h2 className="section-title">{t('Ignored folders')}</h2><p className="muted">{t('They are not read in the next scans.')}</p></div>
        <div className="settings-panel">
          {settings.excludes.length === 0 ? <p className="muted">{t('No ignored folders.')}</p> : (
            <ul className="exclude-list">
              {settings.excludes.map((folder) => (
                <li key={folder}>
                  <span className="truncate" title={folder}>{folder}</span>
                  <IconButton icon="close" label={t('Stop ignoring {0}', folder)} onClick={() => void app.updateSettings({ excludes: settings.excludes.filter((f) => f !== folder) })} />
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="button" onClick={() => void addExclude()}>{t('Add folder')}</button>
        </div>
      </section>
      <section className="settings-row">
        <div><h2 className="section-title">{t('Recommendations')}</h2><p className="muted">{t('They apply from the next scan or deletion.')}</p></div>
        <div className="settings-panel settings-fields">
          <NumberField label={t('Old downloads, in days')} value={settings.downloadsDays} hint={t('Items unchanged for longer than this.')} onCommit={(value) => void app.updateSettings({ downloadsDays: value })} />
          <NumberField label={t('Forgotten installers, in days')} value={settings.installerDays} hint={t('Installers in Downloads, Desktop and Documents.')} onCommit={(value) => void app.updateSettings({ installerDays: value })} />
        </div>
      </section>
      <section className="settings-row">
        <div><h2 className="section-title">{t('Protection')}</h2><p className="muted">{t('Always on and cannot be turned off.')}</p></div>
        <div className="settings-panel">
          <ul className="bullet-list">
            <li>{t('Nothing is deleted without your review and confirmation.')}</li>
            <li>{t('Windows, Program Files, ProgramData and profile folders are refused. Exceptions: known temporary files and caches.')}</li>
            <li>{t('Before deleting, each item is checked again. If it changed since the scan, it stays where it is.')}</li>
            <li>{t('Links are not followed, so there is no risk of deleting what they point to.')}</li>
            <li>{t('Every deletion is recorded in Reports.')}</li>
          </ul>
        </div>
      </section>
      <section className="settings-row">
        <div><h2 className="section-title">{t('About')}</h2></div>
        <div className="settings-panel">
          <p>DiskHunter {info?.version}{info?.isAdmin ? t(', in administrator mode') : ''}</p>
          {info && !info.isAdmin && (
            <button type="button" className="button" onClick={() => void api.relaunchAsAdmin().then((result) => { if (!result.ok && result.reason) app.toast(result.reason, 'error'); })}>
              {t('Open as administrator')}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
