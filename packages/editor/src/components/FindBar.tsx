/**
 * The bar of Find and Replace over the sheet (Ctrl+F, Ctrl+H): what to look for, where we are among the places found,
 * to the next or previous one (Enter, Shift+Enter, F3), match case and whole names, and the replacement. Escape closes.
 */
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { t, type Catalog } from '@kalketa/i18n';

export interface FindState {
  readonly query: string;
  readonly replacement: string;
  /** The row of the replacement is shown. */
  readonly replacing: boolean;
  readonly matchCase: boolean;
  readonly wholeWord: boolean;
  /** Only names of quantities in the calculation, not text or units. */
  readonly names: boolean;
  /** Which of the places found is the current one, from 0. */
  readonly index: number;
  /** Raised when the bar is asked for again, to take the cursor back into it. */
  readonly asked: number;
}

interface Props {
  readonly catalog: Catalog;
  readonly find: FindState;
  readonly count: number;
  onChange(change: Partial<FindState>): void;
  onStep(by: 1 | -1): void;
  onReplace(): void;
  onReplaceAll(): void;
  onClose(): void;
}

export function FindBar({ catalog, find, count, onChange, onStep, onReplace, onReplaceAll, onClose }: Props) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, [find.asked]);

  // Enter in a field; Escape and F3 anywhere in the bar (a button of it holds the focus after a click).
  const enterIn = (enter: () => void) => (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (e.shiftKey) onStep(-1);
    else enter();
  };
  const barKeys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'F3') onStep(e.shiftKey ? -1 : 1);
    else return;
    e.preventDefault();
    // Not to the shortcuts of the window: Shift+F3 puts in a function there.
    e.stopPropagation();
  };
  // With nothing left to replace the button turns off and would take the keys out of the bar with it (Esc).
  const backToField = (run: () => void) => () => {
    run();
    input.current?.focus();
  };
  const toggle = (on: boolean, label: string, text: string, change: Partial<FindState>, off = false) => (
    <button type="button" className={on ? 'on' : ''} aria-pressed={on} title={label} aria-label={label} disabled={off} onClick={() => onChange({ ...change, index: 0 })}>
      {text}
    </button>
  );
  const button = (label: string, text: string, run: () => void, name: string) => (
    <button type="button" data-find={name} title={label} aria-label={label} disabled={count === 0} onClick={run}>
      {text}
    </button>
  );

  return (
    <div className="find-bar" role="search" onKeyDown={barKeys}>
      <div className="find-row">
        <input ref={input} data-find="query" value={find.query} placeholder={t(catalog, 'find.placeholder')} aria-label={t(catalog, 'find.placeholder')} onChange={(e) => onChange({ query: e.target.value, index: 0 })} onKeyDown={enterIn(() => onStep(1))} />
        <span className="find-count" aria-live="polite">
          {find.query === '' ? '' : count === 0 ? t(catalog, 'find.none') : `${Math.min(find.index, count - 1) + 1} / ${count}`}
        </span>
        {/* A name is searched whole and by its case, so the two beside have nothing to say then. */}
        {toggle(find.names, t(catalog, 'find.names'), '𝑥', { names: !find.names })}
        {toggle(!find.names && find.matchCase, t(catalog, 'find.case'), 'Aa', { matchCase: !find.matchCase }, find.names)}
        {toggle(!find.names && find.wholeWord, t(catalog, 'find.word'), '│ab│', { wholeWord: !find.wholeWord }, find.names)}
        {button(t(catalog, 'find.prev'), '↑', () => onStep(-1), 'prev')}
        {button(t(catalog, 'find.next'), '↓', () => onStep(1), 'next')}
        <button type="button" data-find="close" title={t(catalog, 'find.close')} aria-label={t(catalog, 'find.close')} onClick={onClose}>
          ✕
        </button>
      </div>
      {find.replacing && (
        <div className="find-row">
          <input data-find="replacement" value={find.replacement} placeholder={t(catalog, 'find.replacePlaceholder')} aria-label={t(catalog, 'find.replacePlaceholder')} onChange={(e) => onChange({ replacement: e.target.value })} onKeyDown={enterIn(onReplace)} />
          {button(t(catalog, 'find.replace'), t(catalog, 'find.replace'), backToField(onReplace), 'replace')}
          {button(t(catalog, 'find.replaceAll'), t(catalog, 'find.replaceAll'), backToField(onReplaceAll), 'replace-all')}
        </div>
      )}
    </div>
  );
}
