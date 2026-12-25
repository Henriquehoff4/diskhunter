import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import type { EngineEvent } from '../shared/types';
import { t } from '../shared/i18n';

interface Pending {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout | null;
}

export class EngineError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export class Engine {
  private child: ChildProcessWithoutNullStreams | null = null;
  private pending = new Map<number, Pending>();
  private slots = new Map<string, number>();
  private nextId = 1;
  private buffer = '';
  private stopping = false;
  private restarts = 0;

  constructor(
    private command: string,
    private args: string[],
    private env: NodeJS.ProcessEnv,
    private onEvent: (event: EngineEvent) => void,
  ) {}

  get ready(): boolean {
    return this.child !== null;
  }

  start(): void {
    const child = spawn(this.command, this.args, { stdio: 'pipe', windowsHide: true, env: this.env, shell: false });
    this.child = child;
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => this.onData(chunk));
    child.stderr.on('data', () => undefined);
    child.on('error', (error) => this.onExit(error.message));
    child.on('exit', (code) => this.onExit(t('The engine exited with code {0}.', code ?? 'desconhecido')));
  }

  private onExit(message: string): void {
    if (!this.child) return;
    this.child = null;
    this.buffer = '';
    for (const entry of this.pending.values()) {
      if (entry.timer) clearTimeout(entry.timer);
      entry.reject(new EngineError('engine-down', t('The scan engine stopped. Scan again.')));
    }
    this.pending.clear();
    if (this.stopping) return;
    this.onEvent({ event: 'engine.down', data: { message } });
    this.restarts += 1;
    setTimeout(() => {
      if (this.stopping || this.child) return;
      this.start();
      this.onEvent({ event: 'engine.up', data: null });
    }, Math.min(10000, 500 * this.restarts));
  }

  private onData(chunk: string): void {
    this.buffer += chunk;
    let index = this.buffer.indexOf('\n');
    while (index >= 0) {
      const line = this.buffer.slice(0, index);
      this.buffer = this.buffer.slice(index + 1);
      if (line.length > 0) this.onLine(line);
      index = this.buffer.indexOf('\n');
    }
  }

  private onLine(line: string): void {
    let message: { id?: number; ok?: boolean; data?: unknown; error?: { code: string; message: string }; event?: string };
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    if (message.event) {
      this.onEvent(message as EngineEvent);
      return;
    }
    const entry = message.id !== undefined ? this.pending.get(message.id) : undefined;
    if (!entry || message.id === undefined) return;
    this.pending.delete(message.id);
    if (entry.timer) clearTimeout(entry.timer);
    if (message.ok) entry.resolve(message.data);
    else entry.reject(new EngineError(message.error?.code ?? 'internal', message.error?.message ?? t('Engine error.')));
  }

  call<T>(cmd: string, args?: unknown, slot?: string, timeoutMs = 120000): Promise<T> {
    if (!this.child) return Promise.reject(new EngineError('engine-down', t('The scan engine is not running.')));
    const id = this.nextId++;
    if (slot) {
      const previous = this.slots.get(slot);
      if (previous !== undefined && this.pending.has(previous)) void this.call('cancel', { target: previous }).catch(() => undefined);
      this.slots.set(slot, id);
    }
    return new Promise<T>((resolve, reject) => {
      const timer = timeoutMs > 0 ? setTimeout(() => {
        this.pending.delete(id);
        reject(new EngineError('timeout', t('The engine took too long to answer.')));
      }, timeoutMs) : null;
      this.pending.set(id, { resolve: resolve as (value: unknown) => void, reject, timer });
      this.child?.stdin.write(`${JSON.stringify({ id, cmd, args: args ?? {} })}\n`);
    });
  }

  stop(): void {
    this.stopping = true;
    this.child?.stdin.end();
    const child = this.child;
    setTimeout(() => child?.kill(), 1500).unref();
  }
}
