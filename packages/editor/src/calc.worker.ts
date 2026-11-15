/// <reference lib="webworker" />
/**
 * The calculation of the open documents, apart from the window: a sheet that calculates for seconds (a differential
 * equation, a solver in a chart) no longer holds up typing, scrolling or the menus. One incremental session per tab,
 * as the window had before; the result goes back without what cannot leave this thread (logic/transfer.ts).
 */
import { defaultRegistry } from '@kalketa/core';
import { LayerSessions } from '@kalketa/sheet';
import type { CalcReply, CalcRequest, CalcRequestFull } from './logic/calcClient.js';
import { forTransfer } from './logic/transfer.js';

const sessions = new Map<number, LayerSessions>();

self.onmessage = (event: MessageEvent<CalcRequest>) => {
  const message = event.data;
  if (message.close) {
    sessions.delete(message.tab);
    return;
  }
  const request = message as CalcRequestFull;
  let session = sessions.get(request.tab);
  if (!session) sessions.set(request.tab, (session = new LayerSessions(defaultRegistry)));
  const start = performance.now();
  let reply: CalcReply;
  try {
    const evaluation = session.evaluate(request.source, request.layers, request.tables, request.blocks, request.libraryKeys);
    reply = { id: request.id, tab: request.tab, source: request.source, cost: performance.now() - start, evaluation: forTransfer(evaluation) };
  } catch (err) {
    reply = { id: request.id, tab: request.tab, source: request.source, cost: performance.now() - start, error: err instanceof Error ? `${err.name}: ${err.message}` : String(err) };
  }
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(reply);
};
