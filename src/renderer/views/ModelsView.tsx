import { formatBytes, formatCount, formatDate, plural } from '../../shared/format';
import { Empty, IconButton } from '../components/ui';
import { api, useApp } from '../state';
import { t } from '../../shared/i18n';

export function ModelsView() {
  const app = useApp();
  const data = app.models;
  if (!data) return <div className="page"><h1 className="page-title">{t('AI models')}</h1><p className="muted">{t('Reading the file headers')}</p></div>;
  const formats = new Map<string, number>();
  for (const model of data.items) formats.set(model.format, (formats.get(model.format) ?? 0) + model.size);
  const sorted = [...formats.entries()].sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...sorted.map(([, bytes]) => bytes));
  return (
    <div className="page">
      <div className="title-row">
        <div>
          <h1 className="page-title">{data.items.length > 0 ? <><span className="num">{formatBytes(data.bytes)}</span> {t('in')} {plural(data.items.length, t('AI model file'), t('AI model files'))}</> : t('AI models')}</h1>
          <p className="page-lead">{t('GGUF, SafeTensors, checkpoints, PyTorch, ONNX and others. The signature of each file is checked in its header, without loading the model.')}</p>
        </div>
      </div>
      {data.items.length === 0 ? (
        <Empty title={t('No models found')}>{t('We looked for files of 1 MB or more by extension, and in the folders of Ollama, LM Studio, Hugging Face, ComfyUI and similar tools.')}</Empty>
      ) : (
        <>
          <section aria-label={t('Space by format')}>
            <ul className="format-list">
              {sorted.map(([format, bytes]) => (
                <li key={format}>
                  <span>{format}</span>
                  <span className="age-track" aria-hidden="true"><span style={{ transform: `scaleX(${bytes / max})` }} /></span>
                  <span className="num muted">{formatBytes(bytes)}</span>
                </li>
              ))}
            </ul>
          </section>
          <div className="table-scroll">
            <table className="data-table models-table">
              <thead>
                <tr><th scope="col"><span className="sr-only">{t('Mark')}</span></th><th scope="col">{t('Model')}</th><th scope="col">{t('Format')}</th><th scope="col">{t('Details')}</th><th scope="col">{t('Source')}</th><th scope="col">{t('Modified')}</th><th scope="col" className="is-right">{t('Size')}</th><th scope="col"><span className="sr-only">{t('Actions')}</span></th></tr>
              </thead>
              <tbody>
                {data.items.map((model) => {
                  const marked = model.partIds.every((id) => app.marked.has(id));
                  const perPart = model.size / Math.max(1, model.partIds.length);
                  const details = [model.arch, model.quant, model.tensors != null ? t('{0} tensors', formatCount(model.tensors)) : null, model.parts > 1 ? t('{0} parts', model.parts) : null].filter(Boolean).join(', ');
                  return (
                    <tr key={model.id} className={app.inspected === model.id ? 'is-inspected' : ''} onClick={() => app.inspect(model.id)}>
                      <td onClick={(event) => event.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={marked}
                          aria-label={t('Mark {0} for deletion', model.name)}
                          onChange={() => (marked ? app.unmark(model.partIds) : app.mark(model.partIds.map((id) => ({ id, name: model.name, bytes: perPart }))))}
                        />
                      </td>
                      <td title={model.path}>
                        <div className="model-name">
                          <button type="button" className="link-cell truncate" onClick={(event) => { event.stopPropagation(); app.inspect(model.id); }}>{model.name}</button>
                          <span className="truncate-start muted fine"><bdi>{model.path}</bdi></span>
                        </div>
                      </td>
                      <td>{model.format}{model.confidence === 'likely' && <span className="tag" title={t('The format comes from the extension. The signature could not be checked.')}>{t('likely')}</span>}</td>
                      <td className="muted">{details || '—'}</td>
                      <td className="muted">{model.runner ?? '—'}</td>
                      <td className="muted num">{formatDate(model.mtime)}</td>
                      <td className="is-right num">{formatBytes(model.size)}</td>
                      <td><IconButton icon="reveal" label={t('Show in File Explorer')} onClick={() => void api.reveal(model.id)} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
