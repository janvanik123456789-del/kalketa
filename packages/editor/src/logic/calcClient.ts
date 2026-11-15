/**
 * The window's side of the calculation in a worker (calc.worker.ts), used for sheets that take long; quick ones are
 * calculated here (calculateHere). One request is calculated at a time; of the ones waiting only the newest of each tab
 * is kept, so fast typing does not pile up calculations of texts already gone.
 * Where no worker can be made (tests, an environment without them, a worker that failed), the calculation runs here as
 * before, synchronously.
 */
import { defaultRegistry, type BlockSource, type Table } from '@kalketa/core';
import { LayerSessions, type Layer, type LayerEvaluation } from '@kalketa/sheet';

export interface CalcInput {
  readonly source: string;
  readonly layers: readonly Layer[];
  readonly tables: readonly Table[];
  readonly blocks: ReadonlyMap<string, BlockSource>;
  readonly libraryKeys: readonly string[];
}

export interface CalcRequest extends Partial<CalcInput> {
  readonly id: number;
  readonly tab: number;
  /** The tab was closed: its session is dropped. */
  readonly close?: boolean;
}

export type CalcRequestFull = CalcRequest & CalcInput;

export interface CalcReply {
  readonly id: number;
  readonly tab: number;
  readonly source: string;
  /** How long the calculation took, ms. */
  readonly cost: number;
  readonly evaluation?: LayerEvaluation;
  readonly error?: string;
}

export interface CalcDone {
  readonly tab: number;
  readonly source: string;
  readonly cost: number;
  readonly evaluation: LayerEvaluation;
}

export class CalcClient {
  private worker: Worker | undefined;
  private running: CalcRequestFull | undefined;
  private readonly waiting = new Map<number, CalcRequestFull>();
  private nextId = 1;
  /** Sessions of the calculation here, where there is no worker. */
  private readonly local = new Map<number, LayerSessions>();

  constructor(
    makeWorker: (() => Worker) | undefined,
    private readonly done: (result: CalcDone) => void,
    /** Whether any tab waits for its result: for "Počítám…". */
    private readonly busy: (tabs: ReadonlySet<number>) => void = () => {},
  ) {
    try {
      this.worker = makeWorker?.();
    } catch {
      this.worker = undefined;
    }
    if (this.worker) {
      this.worker.onmessage = (event: MessageEvent<CalcReply>) => this.answered(event.data);
      // A worker that cannot run (blocked by the environment): what it was given is calculated here.
      this.worker.onerror = () => this.withoutWorker();
    }
  }

  /** Calculate the input for the tab; an earlier request of the tab still waiting is replaced. */
  request(tab: number, input: CalcInput): void {
    const request: CalcRequestFull = { ...input, id: this.nextId++, tab };
    if (!this.worker) {
      this.done(this.here(request));
      return;
    }
    this.waiting.set(tab, request);
    this.pump();
    this.report();
  }

  /** The tab was closed. */
  close(tab: number): void {
    this.waiting.delete(tab);
    this.local.delete(tab);
    this.worker?.postMessage({ id: this.nextId++, tab, close: true } satisfies CalcRequest);
    this.report();
  }

  /** Stops the worker; what was asked of it is not answered any more. */
  dispose(): void {
    this.worker?.terminate();
    this.worker = undefined;
    this.running = undefined;
    this.waiting.clear();
    this.report();
  }

  private pump(): void {
    if (this.running || !this.worker) return;
    const next = this.waiting.values().next().value;
    if (!next) return;
    this.waiting.delete(next.tab);
    this.running = next;
    this.worker.postMessage(next);
  }

  private answered(reply: CalcReply): void {
    const request = this.running;
    this.running = undefined;
    if (request && reply.id === request.id) {
      // A failure inside the worker: the same calculation here, so its own error shows as it would have before.
      const result = reply.evaluation ? { tab: reply.tab, source: reply.source, cost: reply.cost, evaluation: reply.evaluation } : this.here(request);
      // A newer text of the tab is already waiting: this result is shown meanwhile, the newer one follows.
      this.done(result);
    }
    this.pump();
    this.report();
  }

  private withoutWorker(): void {
    this.worker?.terminate();
    this.worker = undefined;
    const pending = [...(this.running ? [this.running] : []), ...this.waiting.values()];
    this.running = undefined;
    this.waiting.clear();
    for (const request of pending) this.done(this.here(request));
    this.report();
  }

  /** A calculation here, now (a quick sheet): in this tab's own session, apart from the worker's. */
  calculateHere(tab: number, input: CalcInput): CalcDone {
    return this.here({ ...input, id: this.nextId++, tab });
  }

  private here(request: CalcRequestFull): CalcDone {
    let session = this.local.get(request.tab);
    if (!session) this.local.set(request.tab, (session = new LayerSessions(defaultRegistry)));
    const start = performance.now();
    const evaluation = session.evaluate(request.source, request.layers, request.tables, request.blocks, request.libraryKeys);
    return { tab: request.tab, source: request.source, cost: performance.now() - start, evaluation };
  }

  private report(): void {
    this.busy(new Set([...(this.running ? [this.running.tab] : []), ...this.waiting.keys()]));
  }
}
