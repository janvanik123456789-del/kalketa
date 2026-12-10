/**
 * The Kalketa editor window: classic menu bar, dockable toolbars, the sheet
 * on pages, a side panel and a status bar.
 *
 * The document (sheet text + tables + files) is the only state that matters;
 * it lives in an undo history and everything else is derived from it.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { defaultRegistry, traceName, formatPicture, parsePicture, rowLabel, TEXT_COLORS, toDecimalComma, type Diagnostic, type Expr, type Statement } from '@kalketa/core';
import { catalogFor, CATALOGS, formatDate, formatDiagnostic, formatNumber, formatUtilization, t, unitGap, type Catalog, type UiKey } from '@kalketa/i18n';
import { buildPrintDocument, canvasValues, printHtml, renderBlockHtml, revisionFooter, type PrintAppendix, type PrintBlock } from '@kalketa/render';
import { beamSketch, drivenScene, emptyScene, readScene, sectionSketch, writeScene, type CanvasScene } from '@kalketa/canvas';
import { CanvasEditor } from '@kalketa/canvas/editor';
import { withAiLayer, copyWithoutAiRecords, hasAiRecords, compareWithSheet, sheetHas, readOutput, addLayer, allDiagnostics, appendixLayers, blockAppendices, documentBlocks, isRemovable, LayerSessions, MAIN_LAYER, removeLayer, freezeRevision, removeRevision, revisionDocument, revisionState, shortHash, tablesByLayer, theorySections, updateLayer, withTheoryIds, conversationsOf, hasConversations, withConversation, withoutConversation, aiMemoryOf, withAiMemory, linkedLibraries, librarySections, entriesOf, newSheetsOf, withEntries, studyAdvice, studyNotes, LARGE_STUDY_PAGES, type StudySettings, aiMadeLines, type SheetEntry, evaluateDocument, type ChangeEntry, type Conversation, type AddableLayerKind, type Layer, type RevisionState, type SheetDocument } from '@kalketa/sheet';
import { buildCommands, shortcutOf, type Command } from './commands.js';
import { applyProposal, catalogText, prepareBriefing, selectTheory, theoryText, writingRules, latexLine, latexPaste, applyProposals, cleanFigureDescription, cleanFormula, cleanReread, cleanMemory, parseNewSheets, DEFAULT_AI_SETTINGS, parseAiSettings, parseProposals, providerById, replacedLines, type ChangeProposal, type AiSettings, type ChatTurn, type CheckReport, type ChoiceBlock, type NoteBlock, DETAIL_LEVELS, isRoundResult, loneNumbers, noteText, proseOf, pythonLines, reportedNames, checkTitle, sheetNeedsAnswer, sheetReport, pythonReport, type SheetCheck } from '@kalketa/ai';
import { ChatPane } from './components/ChatPane.js';
import { TheoryLibraryDialog } from './components/TheoryLibraryDialog.js';
import { sourceText, useTheoryLibraries, withoutDuplicates, type FoundLibrary } from './theoryLibraries.js';
import { aiSources } from './logic/aiSources.js';
import { aiProtocol } from './logic/aiProtocol.js';
import { StudyDialog } from './components/StudyDialog.js';
import { PdfCropDialog, type CutAnchor } from './components/PdfCropDialog.js';
import { studyImport } from './logic/studyImport.js';
import { RereadDialog } from './components/RereadDialog.js';
import { cutOut, loadPdf, pageContent } from './logic/pdfDocs.js';
import { pageLayout } from './logic/pdfLayout.js';
import { matchRun, sourcePageLabels, textRuns, type RereadChange, type TextRun } from './logic/pdfReread.js';
import { replacedIds, withoutReplaced } from './logic/proposalReplace.js';
import { shiftedEntries } from './logic/proposalShift.js';
import { proposalEffect, type ProposalEffect } from './logic/proposalEffect.js';
import type { NewSheetView, ProposalView } from './components/ProposalCard.js';
import type { AnswerProposals } from './components/ChatPane.js';
import { languageGuide, sheetContext } from './logic/aiContext.js';
import { exampleDocument, SAMPLE_FIELDS, samplePicture, samples, sampleSource, savedSampleTitle, subfieldName, type Sample } from './samples.js';
import { catalogItems, formulaText, lookupAnswer, sampleText } from './logic/aiCatalog.js';
import { runMcpTool, type McpEnvironment } from './logic/mcpTools.js';
import { sheetCheckWords } from './logic/sheetCheckWords.js';
import { pythonCheckWords } from './logic/pythonCheckWords.js';
import { McpDialog, McpHelpDialog, mcpStatusText } from './components/McpDialog.js';
import { StartScreen } from './components/StartScreen.js';
import { Ribbon } from './components/Ribbon.js';
import { CONTROLS_KEY, readControls } from './logic/controls.js';
import { NavigatorPane, type CheckItem, type OutlineItem, type ProblemItem } from './components/NavigatorPane.js';
import type { InsertChoice } from './components/InsertMenu.js';
import { importedSmath } from './logic/importedSmath.js';
import { chooseFile, desktop, emptyDocument, fileName, fileUri, largestParts, openBytes, pickAndOpen, saveDocument, tableCache, type FileRef, type OpenedFile, type McpState } from './document.js';
import { record, redo, undo, type History } from './logic/history.js';
import { closeTab, cycleTab, fileNameOf, isDirty, isPristine, newTab, openTab, unsavedDraft, type DocTab, type Tabs } from './logic/documents.js';
import { pageGeometry } from './logic/pages.js';
import { pickOf, replacePickKey } from './logic/pick.js';
import { deleteLineRanges, deleteLines, insertLineAfter, moveLines, replaceLines, segments } from './logic/segments.js';
import { dropChangedExampleMarks } from './logic/exampleMark.js';
import { FormulaLibraryDialog } from './components/FormulaLibraryDialog.js';
import { FORMULA_LIBRARY } from './formulaLibrary.js';
import { FAVOURITES_KEY, readFavourites, toggleFavourite } from './logic/formulaFavourites.js';
import { insertion, sheetNames, text as libraryText, type Entry } from '@kalketa/library';
import { FUNCTION_TEMPLATES, parseLayout, setVisible, templateParts, type ToolbarLayout } from './logic/toolbars.js';
import { createTable, importTableFile, pasteTable, type TableChange } from './tableActions.js';
import { aiExportText } from './logic/aiExport.js';
import { captionOf, fromFile, pictureLine, picturePath, pixelWidth, widthFor, type IncomingPicture } from './logic/pictures.js';
import { importBlockFile } from './blockActions.js';
import type { SmathReport } from '@kalketa/import';
import { ImportReportDialog } from './components/ImportReportDialog.js';
import { AboutDialog, CustomizeDialog, Dialog, FunctionHelpDialog, InsertFunctionDialog, MatrixSizeDialog, PropertiesDialog, SettingsDialog, ShortcutsDialog } from './components/Dialogs.js';
import { matrixTemplate } from './logic/matrixEdit.js';
import { helpNamesOfLine } from './logic/functionHelp.js';
import { FitDialog } from './components/FitDialog.js';
import { ChartDialog } from './components/ChartDialog.js';
import type { ChartFunction, ChartRelation, ChartSources } from './logic/chartInsert.js';
import { ChartLookDialog } from '@kalketa/chart-editor';
import { withMathFont } from './mathFont.js';
import { chartLookText, lookDifference, parseChartLook } from '@kalketa/chart';
import { PythonRunnerContext, type PythonRunner } from './components/PythonCheck.js';
import { applyEdits, fitCharts, fitSeries, readFit, type FitChoice, type LineEdit } from './logic/curveFit.js';
import { DocumentTabs } from './components/DocumentTabs.js';
import { RevisionsDialog } from './components/Revisions.js';
import { Inspector } from './components/Inspector.js';
import { TextProperties, TEXT_FONT_KINDS, TEXT_SIZES } from './components/TextProperties.js';
import type { TextFormat } from './components/TextRowEditor.js';
import { fontValue, useSystemFonts } from './logic/systemFonts.js';
import { ask, askChoice, askConfirm, AskHost } from './components/Ask.js';
import { LAYER_GLYPH, LayersPane, LayerTabs } from './components/LayersPane.js';
import { NotesView } from './components/NotesView.js';
import { MenuBar, type Menu, type MenuItem } from './components/MenuBar.js';
import { SheetView, type EditRange } from './components/SheetView.js';
import { TablesView } from './components/TablesView.js';
import { ToolbarFrame, toolbarName } from './components/Toolbars.js';
import { CalcClient, type CalcDone } from './logic/calcClient.js';
import { FindBar, type FindState } from './components/FindBar.js';
import { findMatches, replaceMatches } from './logic/find.js';
import { alignedEvaluation } from './logic/aligned.js';
import CalcWorker from './calc.worker.ts?worker&inline';

type Pane = 'details' | 'nav' | 'tables' | 'layers' | 'chat' | 'none';
/** The side pane's tabs and their labels. */
const PANE_TABS: readonly (readonly [Exclude<Pane, 'none'>, Parameters<typeof t>[1]])[] = [
  ['details', 'cmd.view.paneDetails'],
  ['nav', 'pane.navTab'],
  ['tables', 'cmd.view.paneTables'],
  ['layers', 'cmd.view.paneLayers'],
  ['chat', 'pane.chatTab'],
];
type Tab = DocTab<SheetDocument, FileRef>;
/** Rows copied by Ctrl+C with what they use (pictures, tables), for Ctrl+V in any calculation of the window. */
let rowClipboard: { readonly text: string; readonly files: ReadonlyMap<string, Uint8Array>; readonly tables: SheetDocument['tables'] } | undefined;

type DialogKind = 'mcp' | 'mcpHelp' | 'settings' | 'properties' | 'revisions' | 'customize' | 'shortcuts' | 'functions' | 'insertFunction' | 'insertFormula' | 'about' | 'study' | 'fit' | 'chart' | 'matrix';

const MM_TO_PX = 96 / 25.4;
const PAGE_GAP_PX = 24;
const ZOOM_STEPS = [0.3, 0.4, 0.5, 0.6, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
const LANGUAGE_KEY = 'kalketa.uiLanguage';
const TOOLBARS_KEY = 'kalketa.toolbars';
const RECENT_KEY = 'kalketa.recent';
/** The files open in the first window when it was last used: open again at the start. */
const SESSION_KEY = 'kalketa.session';
const RECENT_LIMIT = 8;
const SIZE_LIMIT_KEY = 'kalketa.sizeLimitMb';
const CANVAS_MODE_KEY = 'kalketa.canvasMode';
/** The ribbon shows only its tabs. */
const RIBBON_COLLAPSED_KEY = 'kalketa.ribbonCollapsed';
const PYTHON_ENGINE_KEY = 'kalketa.pythonEngine';
const PYTHON_ASK_AI_KEY = 'kalketa.pythonAskAi';
const GREEK_CAPITALS_KEY = 'kalketa.greekCapitals';
/** Provider and model of the AI; keys are kept by the desktop application, not here. */
const AI_SETTINGS_KEY = 'kalketa.ai';
const DEFAULT_SIZE_LIMIT_MB = 50;
/** A sheet whose calculation takes longer than this (ms) waits with it until values stop changing. */
const SLOW_CALCULATION_MS = 100;
/** How long after the last key or slider step such a sheet is calculated (ms). */
const SETTLE_MS = 600;
/** A sheet whose last calculation took this long is calculated in the worker (calc.worker.ts), ms. */
const WORKER_FROM_MS = 250;
/** How long a tab stays in the worker after a calculation that took that long, ms. */
const SLOW_STAYS_MS = 30_000;
/** What a tab shows before its first result comes from the worker. */
const EMPTY_EVALUATION = new LayerSessions(defaultRegistry).evaluate('', [], []);
const linesIn = (text: string) => text.split('\n').length;
/** Layers open side by side at most. */
const MAX_PANES = 2;

// Small remembered preferences; storage may be unavailable.
function stored(key: string): string | null {
  try {
    // Settings saved before the program was renamed (calccanvas.*) are read as well.
    return localStorage.getItem(key) ?? localStorage.getItem(key.replace(/^kalketa\./, 'calccanvas.'));
  } catch {
    return null;
  }
}
function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not remembered; harmless.
  }
}

function initialLanguage(): string {
  const saved = stored(LANGUAGE_KEY);
  if (saved && CATALOGS[saved]) return saved;
  // The desktop app passes the system language; a browser has its own.
  const system = (new URLSearchParams(location.search).get('lang') ?? navigator.language).slice(0, 2);
  return CATALOGS[system] ? system : 'en';
}

/** Name of a layer: its own, or the name of its kind in the given language. */
function layerName(layer: Layer, catalog: Catalog): string {
  return layer.name ?? t(catalog, `layer.kind.${layer.kind}`);
}

function sessionFiles(): string[] {
  try {
    const list = JSON.parse(stored(SESSION_KEY) ?? '[]') as unknown;
    return Array.isArray(list) ? list.filter((p): p is string => typeof p === 'string') : [];
  } catch {
    return [];
  }
}

function recentFiles(): string[] {
  try {
    const list = JSON.parse(stored(RECENT_KEY) ?? '[]') as unknown;
    return Array.isArray(list) ? list.filter((p): p is string => typeof p === 'string').slice(0, RECENT_LIMIT) : [];
  } catch {
    return [];
  }
}

/** A conversation without a question for this long has ended: its memory is rewritten. */
const IDLE_ENDS_CONVERSATION = 3 * 60 * 1000;

/** Equation numbers: as set, else in the book style those of formulas (as textbooks number them). */
/** A drawing (SVG) as a PNG on white, at most 1600 px on its longer side: what a model that reads pictures takes. */
async function svgToPng(svg: Uint8Array): Promise<Uint8Array> {
  const url = URL.createObjectURL(new Blob([svg as BlobPart], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('svg'));
      image.src = url;
    });
    const [w, h] = [image.naturalWidth || 800, image.naturalHeight || 600];
    const scale = Math.min(2, 1600 / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('png');
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}

function equationNumbers(layout: SheetDocument['layout']): SheetDocument['layout']['equations'] {
  return layout.equations ?? (layout.style === 'book' ? 'formulas' : undefined);
}

/** The conversation in the sheet that keeps what an AI from outside (MCP) proposed, one for each client. */
function mcpConversationId(client: string): string {
  return `mcp-${client.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'client'}`;
}

export function App() {
  // Open calculations, one tab each. Everything below that belongs to one
  // document (history, file, open layers) is read from the active tab.
  const [docs, setDocs] = useState<Tabs<SheetDocument, FileRef>>(() => {
    // An empty tab first: the first window opens in it again the files open when it was last closed;
    // otherwise the start screen stands over it (a new calculation, a file, a sample, a recent file).
    const language = initialLanguage();
    const first = newTab<SheetDocument, FileRef>(emptyDocument(t(catalogFor(language), 'editor.untitled'), language), MAIN_LAYER, undefined, true);
    return { tabs: [first], active: first.id };
  });
  // The start screen: at a start of the program with no files to open again, and from File > Start screen.
  // Another window (Window > New window) was asked for to write in: it starts with the empty calculation.
  const [controls, setControls] = useState(() => readControls(stored(CONTROLS_KEY)));
  const [favourites, setFavourites] = useState(() => readFavourites(stored(FAVOURITES_KEY)));
  /** The formula of the library the dialog opens on (a favourite chosen in "/"). */
  const [formulaShown, setFormulaShown] = useState<string | undefined>(undefined);
  const [startOpen, setStartOpen] = useState(() => controls.startScreen && !new URLSearchParams(location.search).has('blank') && !(!!desktop && sessionFiles().length > 0));
  // A new calculation from its intent: asked for ('pending'), then the tab whose next conversation it is.
  const [intentFor, setIntentFor] = useState<number | 'pending' | undefined>();
  const [ribbonCollapsed, setRibbonCollapsed] = useState(() => stored(RIBBON_COLLAPSED_KEY) === 'yes');
  const tab = docs.tabs.find((d) => d.id === docs.active) ?? docs.tabs[0]!;
  /** A saved calculation is called by its file name; a new one by its title. */
  const docLabel = (d: Tab) =>
    d.path !== undefined ? fileNameOf(d.path) : d.fileRef?.kind === 'handle' ? d.fileRef.handle.name : d.history.present.manifest.title;
  const label = docLabel(tab);
  /** Changes the active document's tab; later changes of the same event build on earlier ones. */
  const updateTab = (f: (d: Tab) => Tab) => {
    const id = tab.id;
    setDocs((s) => ({ ...s, tabs: s.tabs.map((d) => (d.id === id ? f(d) : d)) }));
  };
  const history = tab.history;
  const setHistory = (f: (h: History<SheetDocument>) => History<SheetDocument>) => updateTab((d) => ({ ...d, history: f(d.history) }));
  const doc = history.present;
  const dirty = isDirty(tab);
  const anyDirty = docs.tabs.some(isDirty);
  const fileRef = tab.fileRef;
  const setSavedDoc = (saved: SheetDocument) => updateTab((d) => ({ ...d, savedDoc: saved }));
  const setFileRef = (ref: FileRef) => updateTab((d) => ({ ...d, fileRef: ref, ...(ref.kind === 'path' ? { path: ref.path } : {}) }));
  const [recent, setRecent] = useState(recentFiles);
  const [language, setLanguage] = useState(initialLanguage);
  const [tableEditor, setTableEditor] = useState(false);
  const [editing, setEditing] = useState<EditRange | undefined>();
  /** The bar of Find and Replace; open while it has a state, what was looked for is kept when it closes. */
  const [find, setFind] = useState<FindState | undefined>();
  const lastFind = useRef<FindState>({ query: '', replacement: '', replacing: false, matchCase: false, wholeWord: false, names: false, index: 0, asked: 0 });
  if (find) lastFind.current = find;
  const [selected, setSelected] = useState<number | undefined>();
  // The line of text being edited as in a word processor: what the Format menu and the pane change.
  const [textFormat, setTextFormat] = useState<TextFormat | undefined>();
  const systemFonts = useSystemFonts();
  // More colours…: the palette of the Properties pane opens (the pane shown if hidden).
  const [paletteRequest, setPaletteRequest] = useState(0);
  const morePaletteColors = () => {
    if (pane === 'none' || pane === 'chat') choosePane('details');
    setPaletteRequest((n) => n + 1);
  };
  // Each Edit > Select all (Ctrl+A) counts up: the active sheet marks all its rows.
  const [selectAll, setSelectAll] = useState(0);
  const [notice, setNotice] = useState<string | undefined>();
  const [dialog, setDialog] = useState<DialogKind | undefined>();
  // Kalketa as an MCP server: its state from the main process, for the status bar and the dialog.
  const [mcp, setMcp] = useState<McpState>();
  // What the tools of the MCP server read, as the editor is now (set on every render, read when a tool is called).
  const mcpEnv = useRef<McpEnvironment | undefined>(undefined);
  // The turn a proposal from outside gets in its conversation: counted here too, as two calls may come before a redraw.
  const mcpTurns = useRef(new Map<string, number>());
  const mcpTurn = (conversation: string, inSheet: number) => {
    const k = Math.max(inSheet, (mcpTurns.current.get(conversation) ?? -1) + 1);
    mcpTurns.current.set(conversation, k);
    return k;
  };
  useEffect(() => {
    if (!desktop?.mcpState) return;
    void desktop.mcpState().then(setMcp);
    desktop.onMcpState?.(setMcp);
    desktop.onMcpCall?.((call) => {
      void (async () => {
        let answer: { ok: boolean; text: string };
        try {
          answer = mcpEnv.current ? await runMcpTool(call.tool, call.args, mcpEnv.current) : { ok: false, text: 'Kalketa is not ready yet.' };
        } catch (error) {
          answer = { ok: false, text: `Kalketa: ${error instanceof Error ? error.message : String(error)}` };
        }
        desktop!.mcpResult?.({ id: call.id, ...answer });
      })();
    });
  }, []);
  const [importReport, setImportReport] = useState<SmathReport | undefined>();
  const [zoomChoice, setZoomChoice] = useState(() => (stored('kalketa.zoom') === 'fit3' ? 'fit2' : (stored('kalketa.zoom') ?? 'fit2')));
  // The layer tabs do what the Layers panel did, so the panel no longer opens by itself at start.
  // The chat pane is not opened at start: the AI is off until the user switches it on.
  const [pane, setPane] = useState<Pane>(() => (['details', 'nav', 'tables', 'none'].includes(stored('kalketa.pane') ?? '') ? (stored('kalketa.pane') as Pane) : stored('kalketa.pane') === 'layers' ? 'none' : 'details'));
  // Switched on by the user for this run of the program only: until then nothing is sent to any server.
  const [aiOn, setAiOn] = useState(false);
  const [paneWidth, setPaneWidth] = useState(() => Number(stored('kalketa.paneWidth')) || 380);
  // Layers open side by side in this document, and which of them is being worked on.
  const panes = tab.panes;
  const setPanes = (next: readonly string[]) => updateTab((d) => ({ ...d, panes: next }));
  const activePane = tab.activePane;
  const setActivePane = (index: number) => updateTab((d) => ({ ...d, activePane: index }));
  const [sizeLimit, setSizeLimit] = useState(() => Number(stored(SIZE_LIMIT_KEY)) || DEFAULT_SIZE_LIMIT_MB);
  const [toolbars, setToolbars] = useState<ToolbarLayout>(() => parseLayout(stored(TOOLBARS_KEY)));
  const [scrollWidth, setScrollWidth] = useState(1000);
  const scrollRef = useRef<HTMLDivElement>(null);

  const ui = catalogFor(language);
  // The user writes numbers the way the program language does: 50,5 in Czech.
  const decimalComma = formatNumber(1.5, ui).includes(',');
  const printCatalog = catalogFor(doc.manifest.language ?? language);
  /** Numbers of the ticks of a chart as the print writes them (4 digits, decimal comma of the language). */
  const chartNumber = useCallback((v: number) => formatNumber(v, printCatalog, { digits: 4 }).replace('-', '−'), [printCatalog]);
  // The calculation of each open document runs in a worker (calc.worker.ts): the window answers while it calculates.
  // Its results by tab as they come; cost: how long the last one took (ms), lastSource: the sheet it was done for.
  const [calculated, setCalculated] = useState<ReadonlyMap<number, CalcDone>>(new Map());
  const [calculating, setCalculating] = useState<ReadonlySet<number>>(new Set());
  const calc = useRef<CalcClient | undefined>(undefined);
  /** The newest result of each tab, calculated here or in the worker. */
  const latest = useRef(new Map<number, CalcDone>());
  /**
   * Until when each tab stays in the worker (Date.now()): a sheet once slow is worked on around its slow lines for a
   * while (each key of them, a line typed whole, the lines read from them) and should not freeze the window at the
   * first key of each.
   */
  const slowFor = useRef(new Map<number, number>());
  const noteCost = (id: number, cost: number) => {
    if (cost >= WORKER_FROM_MS) slowFor.current.set(id, Date.now() + SLOW_STAYS_MS);
  };
  /** The client of the worker, made when first needed (again after the component was taken down and put back). */
  const calcClient = () =>
    (calc.current ??= new CalcClient(
      typeof Worker === 'undefined' ? undefined : () => new CalcWorker(),
      (done) => {
        latest.current.set(done.tab, done);
        noteCost(done.tab, done.cost);
        setCalculated((all) => new Map(all).set(done.tab, done));
      },
      (tabs) => setCalculating(tabs),
    ));
  useEffect(
    () => () => {
      calc.current?.dispose();
      calc.current = undefined;
    },
    [],
  );
  const engines = useRef(new Map<number, { tables: ReturnType<typeof tableCache>; cost: number; lastSource?: string }>());
  let engine = engines.current.get(tab.id);
  if (!engine) {
    engine = { tables: tableCache(defaultRegistry), cost: 0 };
    engines.current.set(tab.id, engine);
  }
  const { tables: buildTables } = engine;
  useEffect(() => {
    for (const id of engines.current.keys()) {
      if (docs.tabs.some((d) => d.id === id)) continue;
      engines.current.delete(id);
      latest.current.delete(id);
      slowFor.current.delete(id);
      calc.current?.close(id);
      setCalculated((all) => {
        const rest = new Map(all);
        rest.delete(id);
        return rest;
      });
    }
  }, [docs.tabs]);

  const { tables, diagnostics: tableDiagnostics } = useMemo(() => buildTables(doc), [buildTables, doc.tables]);
  const blocks = useMemo(() => documentBlocks(doc), [doc.blocks]);
  // A sheet that takes long to calculate (integrals, charts, solvers) is not calculated at every key or every
  // step of a slider: while values change and the lines stay the same, it waits until the change stops
  // (a pause, the line left), and is then calculated whole. A quick sheet answers every key as before.
  const [settledSource, setSettledSource] = useState<{ readonly tab: number; readonly source: string } | undefined>();
  const lastCalculated = engine.lastSource;
  // A sheet that took long calculates in the worker (below): the window answers anyway, and of the texts typed only the
  // newest waits there, so it needs no waiting for a pause; that is for a sheet calculated here.
  const previous = latest.current.get(tab.id);
  const inWorker = Date.now() < (slowFor.current.get(tab.id) ?? 0) || (previous?.cost ?? 0) >= WORKER_FROM_MS || calculating.has(tab.id);
  const waiting =
    !inWorker &&
    engine.cost > SLOW_CALCULATION_MS &&
    lastCalculated !== undefined &&
    lastCalculated !== doc.source &&
    !(settledSource?.tab === tab.id && settledSource.source === doc.source) &&
    linesIn(lastCalculated) === linesIn(doc.source);
  const calcSource = waiting ? lastCalculated : doc.source;
  // Keys of the theory libraries linked: text may cite them ([PP:T3]); the rest it cites is warned about.
  const libraryKeys = useMemo(() => linkedLibraries(doc).map((link) => link.key).join(' '), [doc.files]);
  const input = useMemo(
    () => ({ source: calcSource, layers: doc.layers, tables, blocks, libraryKeys: libraryKeys ? libraryKeys.split(' ') : [] }),
    [calcSource, doc.layers, tables, blocks, libraryKeys],
  );
  // A quick sheet is calculated here, in this very render, as always: what the window shows is the text as it is.
  // One that took long goes to the worker, and the window answers meanwhile; back here once it is quick again.
  const quick = !inWorker;
  const here = useMemo(() => (quick ? calcClient().calculateHere(tab.id, input) : undefined), [quick, tab.id, input]);
  if (here && latest.current.get(tab.id) !== here) {
    latest.current.set(tab.id, here);
    noteCost(tab.id, here.cost);
  }
  useEffect(() => {
    if (!quick) calcClient().request(tab.id, input);
  }, [quick, tab.id, input]);
  // Until the first result of a tab comes, an empty sheet: its lines are shown, their values follow.
  const done = here ?? latest.current.get(tab.id) ?? calculated.get(tab.id);
  // A result of the worker for a text with other lines than now: laid over the text (logic/aligned.ts), never the
  // lines laid out by it. With the same lines it stands as it is, as "recalculates when you stop" always had it.
  const evaluation = useMemo(() => {
    const result = done?.evaluation ?? EMPTY_EVALUATION;
    return done && linesIn(done.source) !== linesIn(doc.source) ? alignedEvaluation(result, doc.source, doc.layers, defaultRegistry) : result;
  }, [done, doc.source, doc.layers]);
  engine.cost = done?.cost ?? 0;
  if (done) engine.lastSource = done.source;
  else delete engine.lastSource;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSettledSource({ tab: tab.id, source: doc.source }), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [waiting, doc.source, tab.id]);
  // The line left (Enter, a click elsewhere): calculated at once.
  useEffect(() => {
    if (!editing && engine.lastSource !== doc.source) setSettledSource({ tab: tab.id, source: doc.source });
  }, [editing]);

  // Open layers side by side; the active one is being worked on. The printed
  // sheet and auxiliary calculations are edited as pages, data layers as
  // tables, notes as text.
  const layerById = (id: string) => doc.layers.find((l) => l.id === id);
  const firstVisible = (layers: readonly Layer[]) => (layers.find((l) => l.visible) ?? layers[0]!).id;
  const openPanes = panes.filter((id) => layerById(id));
  if (openPanes.length === 0) openPanes.push(firstVisible(doc.layers));
  const activeIndex = Math.min(activePane, openPanes.length - 1);
  const layer = layerById(openPanes[activeIndex]!)!;
  const textOf = (l: Layer) => (l.kind === 'sheet' ? doc.source : (l.text ?? ''));
  const resultOf = (l: Layer) => (l.kind === 'calc' ? evaluation.aux.get(l.id) : undefined) ?? evaluation.main;
  const text = textOf(layer);
  const result = resultOf(layer);
  const nameOf = (l: Layer) => layerName(l, ui);
  // The line opened (a click, Enter, a new line from a menu) is the one Details speak of; a new line has no
  // statement yet, so none. Never one left selected before, which the switches of Details would rewrite.
  useEffect(() => {
    if (!editing) return;
    const moved = lastOpened.current !== editing.start;
    lastOpened.current = editing.start;
    // A new line gets its statement once calculated, while it is still open.
    const opened = engine.lastSource === doc.source ? result.statements.findIndex((s) => s.statement.span.line === editing.start) : -1;
    if (opened >= 0) setSelected(opened);
    else if (moved) setSelected(undefined);
  }, [editing?.start, layer.id, result]);
  // The line closed stays selected once it is calculated (a new one has its statement only then): Details keep
  // speaking of it, and its switches can be used one after another.
  const lastOpened = useRef<number | undefined>(undefined);
  useEffect(() => {
    // Only a result of the text as it is now: in one calculated before, another line may stand at that number.
    if (editing || lastOpened.current === undefined || engine.lastSource !== doc.source) return;
    const closed = result.statements.findIndex((s) => s.statement.span.line === lastOpened.current);
    lastOpened.current = undefined;
    if (closed >= 0) setSelected(closed);
  }, [editing, result]);
  /** The text of the selected line of the active layer (its functions are explained in Details). */
  const selectedLine = () => (selected !== undefined ? (text.split('\n')[(result.statements[selected]?.statement.span.line ?? 0) - 1] ?? '') : '');
  const layerTables = useMemo(() => tablesByLayer(doc.layers, doc.tables.keys()), [doc.layers, doc.tables]);
  /**
   * Space by importance: most calculations are just the sheet. A layer gets a
   * tab once it is in use (a data layer with tables, AI notes with text, any
   * layer the user added or opened); the strip appears only when there is
   * more than the sheet, or when the sheet is hidden and must be shown again.
   */
  const inUse = (l: Layer): boolean =>
    l.kind === 'sheet' ||
    l.kind === 'calc' ||
    l.kind === 'sources' ||
    l.kind === 'python' ||
    // AI notes are in use with notes or with conversations kept in them.
    (l.kind === 'ai' && hasConversations(doc.files, l.id)) ||
    (l.kind === 'data' ? (layerTables.get(l.id)?.length ?? 0) > 0 : Boolean(l.text?.trim()));
  // What a canvas shows for {L}: the value of L in the sheet, as its line shows it (5 m).
  const liveValues = useMemo(() => {
    return canvasValues(evaluation.main, ui);
  }, [evaluation.main, ui]);
  const resolveFile = useCallback((path: string) => fileUri(doc, path, liveValues), [doc, liveValues]);
  const openKey = openPanes.join('|');
  const prints = useMemo(
    () =>
      new Map(
        openPanes.flatMap((id) => {
          const l = layerById(id);
          if (l?.kind !== 'sheet' && l?.kind !== 'calc') return [];
          return [[id, buildPrintDocument(resultOf(l), { catalog: printCatalog, registry: defaultRegistry, digits: doc.layout.digits, title: '', showHidden: true, resolveFile, ...(doc.layout.summary ? { summary: doc.layout.summary } : {}), ...(equationNumbers(doc.layout) ? { equations: equationNumbers(doc.layout)! } : {}), ...(doc.layout.verdict ? { verdict: doc.layout.verdict } : {}), ...(doc.layout.money ? { money: doc.layout.money } : {}), ...(doc.layout.headings ? { headings: doc.layout.headings } : {}), ...(doc.layout.chartStyle ? { chartStyle: doc.layout.chartStyle } : {}) })] as const];
        }),
      ),
    [evaluation, openKey, printCatalog, doc.layout.digits, doc.layout.summary, doc.layout.equations, doc.layout.style, doc.layout.verdict, doc.layout.money, doc.layout.headings, doc.layout.chartStyle, resolveFile],
  );

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    // "Fit pages" needs the width pages really get: inside a panel, without its scroll bar.
    const measure = () => {
      const sheet = element.querySelector<HTMLElement>('.sheet-scroll');
      setScrollWidth(sheet ? sheet.clientWidth : element.clientWidth / Math.max(1, element.children.length));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    element.querySelectorAll('.sheet-scroll').forEach((sheet) => observer.observe(sheet));
    measure();
    return () => observer.disconnect();
  });

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    document.title = `${label}${dirty ? ' •' : ''} — Kalketa`;
    // The message names the documents: an unsaved one in another tab is no mystery then.
    const names = docs.tabs
      .filter(isDirty)
      .map((d) => t(ui, d.fileRef === undefined ? 'editor.unsavedNew' : 'editor.unsavedFile', { name: docLabel(d) }))
      .join(', ');
    desktop?.setCloseGuard({
      dirty: anyDirty,
      message: t(ui, 'editor.closeUnsaved', { names }),
      save: t(ui, 'editor.save'),
      discard: t(ui, 'editor.dontSave'),
      cancel: t(ui, 'editor.cancel'),
      textMenu: { cut: t(ui, 'cmd.edit.cut'), copy: t(ui, 'cmd.edit.copy'), paste: t(ui, 'cmd.edit.paste'), selectAll: t(ui, 'cmd.edit.selectAll') },
      hang: { message: t(ui, 'hang.message'), wait: t(ui, 'hang.wait'), reload: t(ui, 'hang.reload') },
    });
    if (!anyDirty || desktop) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [label, dirty, anyDirty, ui, docs.tabs]);

  // ------------------------------------------------------------------------
  // Document changes (all go through the undo history)
  // ------------------------------------------------------------------------

  /** `group` merges quick successive changes (typing in one line) into one undo step. */
  const change = (next: SheetDocument, group?: string) => setHistory((h) => record(h, next, group));
  /**
   * A change made from the document as it is when it lands, in this tab: for
   * answers that arrive later, while the user may have changed the calculation.
   */
  const changeWith = (f: (present: SheetDocument) => SheetDocument, group?: string) => setHistory((h) => record(h, f(h.present), group));
  const libraries = useTheoryLibraries(doc, tab.path, change);
  /** Changes the text of a layer; the AI notes and locked layers stay as they are. */
  const setLayerText = (l: Layer, source: string, group?: string, files?: ReadonlyMap<string, Uint8Array>) => {
    if (l.kind === 'ai') return setNotice(t(ui, 'notes.aiReadOnly'));
    if (l.locked) return setNotice(t(ui, 'layers.lockedNotice'));
    const withFiles = files ? { ...doc, files: new Map([...doc.files, ...files]) } : doc;
    change(l.kind === 'sheet' ? { ...withFiles, source } : { ...withFiles, layers: updateLayer(doc.layers, l.id, { text: source }) }, group);
  };
  /** Changes the text of the active layer. */
  const setSource = (source: string, group?: string, files?: ReadonlyMap<string, Uint8Array>) => setLayerText(layer, source, group, files);

  // Find and Replace in the text of the active layer (a sheet or an auxiliary calculation).
  const findable = layer.kind === 'sheet' || layer.kind === 'calc';
  const matches = useMemo(() => (find && findable ? findMatches(text, find.query, find, decimalComma) : []), [find, findable, text, decimalComma]);
  const current = find && matches.length > 0 ? matches[Math.min(find.index, matches.length - 1)] : undefined;
  const found = useMemo(() => (current ? { lines: new Set(matches.map((m) => m.line)), line: current.line } : undefined), [matches, current]);
  const changeFind = (change: Partial<FindState>) => setFind((f) => (f ? { ...f, ...change } : f));
  const openFind = (replacing: boolean) => {
    if (!findable) return;
    // The line being edited closes: the places are shown on the page.
    setEditing(undefined);
    setFind((f) => ({ ...(f ?? lastFind.current), replacing: replacing || (f?.replacing ?? false), asked: (f?.asked ?? lastFind.current.asked) + 1 }));
  };
  const stepFind = (by: 1 | -1) => {
    if (!find) return openFind(false);
    if (matches.length > 0) changeFind({ index: (Math.min(find.index, matches.length - 1) + by + matches.length) % matches.length });
  };
  const replaceFound = (all: boolean) => {
    if (!find || !current) return;
    const places = all ? matches : [current];
    // One step to undo; a locked layer says so and stays.
    setSource(replaceMatches(text, places, find.replacement, decimalComma));
    if (!layer.locked) setNotice(t(ui, 'find.replaced', { count: places.length }));
  };
  useEffect(() => {
    if (!current) return;
    document.querySelector('.layer-view.active .row.found-current, .sheet-scroll .row.found-current')?.scrollIntoView({ block: 'nearest' });
  }, [current?.line, current?.start, find?.query]);

  const setLayers = (layers: Layer[]) => {
    change({ ...doc, layers });
    // A layer the user just hid leaves the workspace.
    const hidden = layers.filter((l) => !l.visible && layerById(l.id)?.visible).map((l) => l.id);
    if (hidden.length > 0) {
      const rest = openPanes.filter((id) => !hidden.includes(id));
      setPanes(rest.length > 0 ? rest : [firstVisible(layers)]);
      setActivePane(0);
    }
  };

  const leaveEditing = () => {
    setEditing(undefined);
    setSelected(undefined);
  };

  /** Shows a layer in the active panel, or switches to the panel that has it. */
  const activate = (id: string) => {
    const open = openPanes.indexOf(id);
    if (open >= 0) setActivePane(open);
    else setPanes(openPanes.map((p, i) => (i === activeIndex ? id : p)));
    leaveEditing();
  };

  /** Opens a layer in a panel of its own next to the others. */
  const openBeside = (id: string) => {
    const open = openPanes.indexOf(id);
    if (open >= 0) {
      setActivePane(open);
    } else {
      const next = openPanes.length < MAX_PANES ? [...openPanes, id] : [...openPanes.slice(0, -1), id];
      setPanes(next);
      setActivePane(next.length - 1);
    }
    leaveEditing();
  };

  const closePane = (index: number) => {
    if (openPanes.length <= 1) return;
    setPanes(openPanes.filter((_, i) => i !== index));
    setActivePane(index < activeIndex || (index === activeIndex && index > 0) ? activeIndex - 1 : activeIndex);
    leaveEditing();
  };

  /** View > One page: the layer being worked on alone. */
  const onePage = () => {
    setPanes([layer.id]);
    setActivePane(0);
    setZoom('fit1');
    leaveEditing();
  };

  /** What stands on the second page: the sheet going on, or a layer beside it (the theory while writing). The first page stays. */
  const chooseSecondPage = (id: string | undefined) => {
    const first = openPanes[0]!;
    setPanes(id && id !== first ? [first, id] : [first]);
    setActivePane(0);
    setZoom('fit2');
    leaveEditing();
  };

  const newLayer = async (kind: AddableLayerKind) => {
    const name = (await ask(t(ui, 'layers.newName'), t(ui, `layer.kind.${kind}`)))?.trim();
    if (!name) return;
    const added = addLayer(doc.layers, kind, name);
    setLayers(added.layers);
    activate(added.id);
  };

  /**
   * The chosen part of a study file into a new sources layer: a heading per
   * chapter, the text of its pages under it. There it is tidied (Clean up PDF
   * text), given pictures, and saved as a theory library (ch. 9.6).
   */
  const importStudy = async (file: FoundLibrary, settings: StudySettings) => {
    if (!file.study) return;
    const content = file.study.content;
    const pages = studyAdvice(content, settings).selected;
    if (pages > LARGE_STUDY_PAGES && !(await askConfirm(t(ui, 'study.toSourcesLarge', { pages: String(pages) })))) return;
    const name = file.library.manifest.title;
    const planned = addLayer(doc.layers, 'sources', name).id;
    setDialog(undefined);
    // A PDF: its pictures and scattered formulas cut out at their place. Else (or if the PDF cannot be drawn) the text alone.
    let made: { text: string; files: ReadonlyMap<string, Uint8Array>; pictures: number; formulas: number } = { text: studyNotes(content, settings), files: new Map(), pictures: 0, formulas: 0 };
    if (content.kind === 'pdf' && desktop) {
      try {
        made = await studyImport(
          { path: file.path, title: name, content, settings },
          {
            ...(tab.path ? { sheetPath: tab.path } : {}),
            folder: `layers/${planned}/images`,
            caption: (page) => t(ui, 'crop.caption', { title: name, page }),
            taken: (path) => doc.files.has(path),
            progress: (page, of) => setNotice(t(ui, 'study.importing', { page: String(page), of: String(of) })),
          },
        );
      } catch {
        setNotice(t(ui, 'study.importNoCuts'));
      }
    }
    let id = planned;
    changeWith((present) => {
      const added = addLayer(present.layers, 'sources', name);
      id = added.id;
      // The layer got another id meanwhile: the paths of its pictures follow it.
      const move = (s: string) => (added.id === planned ? s : s.split(`layers/${planned}/`).join(`layers/${added.id}/`));
      const files = new Map(present.files);
      for (const [path, bytes] of made.files) files.set(move(path), bytes);
      // The study file is remembered: its pages can be read again (Read text again from the PDF).
      return { ...present, files, layers: updateLayer(added.layers, added.id, { text: move(made.text), ...(content.kind === 'pdf' ? { source: file.path } : {}) }) };
    });
    activate(id);
    setNotice(t(ui, made.pictures + made.formulas > 0 ? 'study.toSourcesCuts' : 'study.toSourcesDone', { name, pictures: String(made.pictures), formulas: String(made.formulas) }));
  };

  /**
   * A formula block for a picture of the sheet: the model reads the picture (it must
   * read images) and writes the formula in the calculation language; a note says the
   * AI wrote it, until the user reviews it and deletes the note.
   */
  /**
   * A picture of the sheet read by the model (it must read images): a formula written in the
   * calculation language, or a figure described for search. Passing failures are tried again.
   */
  const askAboutPicture = async (path: string, purpose: 'formula' | 'figure', context = ''): Promise<{ text: string; model: string } | undefined> => {
    const bytes = doc.files.get(path);
    if (!bytes) return undefined;
    // A drawing (SVG) is shown to the model as a picture: models read PNG and JPEG, not SVG.
    if (/\.svg$/i.test(path)) {
      const png = await svgToPng(bytes).catch(() => undefined);
      return png ? askAboutImage(png, 'image/png', purpose, context) : undefined;
    }
    return askAboutImage(bytes, path.endsWith('.jpg') || path.endsWith('.jpeg') ? 'image/jpeg' : 'image/png', purpose, context);
  };
  /** A picture given as bytes (a part of a page of a PDF, a picture of the sheet) read by the model. */
  const askAboutImage = async (bytes: Uint8Array, type: string, purpose: 'formula' | 'figure' | 'text', context = ''): Promise<{ text: string; model: string } | undefined> => {
    if (!desktop) return undefined;
    if (!aiOn) {
      setNotice(t(ui, 'formula.aiOff'));
      return undefined;
    }
    const provider = providerById(aiSettings.provider);
    if (!provider) return undefined;
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    try {
      const ask = {
        provider: provider.id,
        model: aiSettings.model,
        ...(aiSettings.url ? { url: aiSettings.url } : {}),
        ...(aiSettings.effort ? { effort: aiSettings.effort } : {}),
        purpose,
        ...(context ? { context } : {}),
        // The description is written in the language of the user, who searches with it.
        language: language === 'cs' ? 'Czech' : 'English',
        image: { type, data: btoa(binary) },
      };
      // A busy or restarting server fails now and then: tried again after a pause, twice.
      let result = await desktop.aiFormula(ask);
      for (const pause of [3000, 10000]) {
        const passing = !result.ok && (result.problem === 'notRunning' || result.problem === 'empty' || (result.problem === 'provider' && /^5\d\d/.test(result.detail ?? '')));
        if (!passing) break;
        await new Promise((resolve) => setTimeout(resolve, pause));
        result = await desktop.aiFormula(ask);
      }
      if (!result.ok) {
        setNotice(t(ui, 'formula.failed', { problem: result.problem }));
        return undefined;
      }
      return { text: result.text, model: result.model };
    } catch (error) {
      setNotice(t(ui, 'formula.failed', { problem: error instanceof Error ? error.message : String(error) }));
      return undefined;
    }
  };
  /** A formula block for a picture: a note says the AI wrote it, until the user reviews it. */
  const readFormula = async (path: string): Promise<string | undefined> => {
    const answer = await askAboutPicture(path, 'formula');
    const lines = answer ? cleanFormula(answer.text) : undefined;
    // ✦ marks the note of the AI in any language, until the user confirms the formula.
    return lines ? [`' ✦ ${t(ui, 'formula.byAi', { model: answer!.model })}`, ...lines].join('\n') : undefined;
  };
  // Text of the sources read again from the pages of its PDF: how far it is, and the changes to confirm.
  const [rereading, setRereading] = useState<{ done: number; of: number }>();
  const stopReread = useRef(false);
  const [reread, setReread] = useState<{ layer: string; changes: readonly RereadChange[] }>();
  /**
   * Every run of text of the pages the sources took, cut out of its PDF and written again by the
   * model, the old text as a hint; each changed paragraph goes to the user to confirm. The PDF is
   * the one the layer was taken from, else the study file named as the layer.
   */
  const rereadSources = async (layerId: string) => {
    const target = doc.layers.find((l) => l.id === layerId);
    if (!target || !desktop) return;
    if (!aiOn) return setNotice(t(ui, 'formula.aiOff'));
    const sheetPath = tab.path;
    const plain = (s: string) => s.toLowerCase().replace(/\.pdf$/, '').replace(/[^\p{L}\p{N}]+/gu, '');
    let path = target.source;
    if (!path) {
      const list = await desktop.theoryList(sheetPath);
      path = list.find((e) => e.study && /\.pdf$/i.test(e.path) && plain(e.path.split(/[\\/]/).pop() ?? '') === plain(target.name ?? ''))?.path;
    }
    if (!path) return setNotice(t(ui, 'reread.noPdf'));
    const study = await desktop.studyRead(path, sheetPath);
    const labels = study.content.labels;
    const pages = sourcePageLabels(target.text ?? '')
      .map((label) => (labels ? labels.indexOf(label) + 1 : Number(label)))
      .filter((p) => Number.isInteger(p) && p > 0);
    if (pages.length === 0) return setNotice(t(ui, 'reread.noPages'));
    const pdf = await loadPdf(path, sheetPath);
    const sources = target.text ?? '';
    const changes: RereadChange[] = [];
    stopReread.current = false;
    // The runs of all pages first: the count is known, and the progress says it.
    const runs: { page: number; run: TextRun }[] = [];
    for (const p of pages) {
      const page = await pdf.getPage(p);
      const { lines, pictures, drawn, width, height } = await pageContent(page);
      for (const run of textRuns(pageLayout(lines, pictures, { width, height }, drawn))) runs.push({ page: p, run });
    }
    setRereading({ done: 0, of: runs.length });
    for (const [n, { page: p, run }] of runs.entries()) {
      if (stopReread.current) break;
      const page = await pdf.getPage(p);
      // A little room around the lines, so no letter is cut.
      const box = { top: run.box.top - 4, bottom: run.box.bottom + 4, left: run.box.left - 6, right: run.box.right + 6 };
      const answer = await askAboutImage(await cutOut(page, box), 'image/png', 'text', run.text);
      setRereading({ done: n + 1, of: runs.length });
      const text = answer ? cleanReread(answer.text) : undefined;
      const match = text ? matchRun(sources, run.text) : undefined;
      if (!text || !match || text.replace(/\s+/g, ' ') === match.old.replace(/\s+/g, ' ')) continue;
      // A paragraph two runs share is changed once.
      if (changes.some((c) => c.from <= match.to && match.from <= c.to)) continue;
      changes.push({ ...match, text });
    }
    setRereading(undefined);
    if (changes.length === 0) return setNotice(t(ui, 'reread.nothing'));
    setReread({ layer: layerId, changes });
  };

  /** What a figure shows, for search: none for a picture of a formula. */
  const describeFigure = async (path: string, context: string): Promise<string | undefined> => {
    const answer = await askAboutPicture(path, 'figure', context);
    return answer ? cleanFigureDescription(answer.text) : undefined;
  };
  // A cut-out from a study PDF being chosen: the sources wait for it.
  const [cropping, setCropping] = useState<(picture: IncomingPicture, caption: string, anchor: CutAnchor) => void>();
  const pickPdfCrop = (place: (picture: IncomingPicture, caption: string, anchor: CutAnchor) => void) => setCropping(() => place);

  /** Takes a calculation from a file as a block and inserts a line that uses it. */
  const insertBlock = async () => {
    const added = await importBlockFile(doc, ui);
    if (!added) return;
    if ('failed' in added) return setNotice(t(ui, 'blocks.openFailed', { name: added.failed }));
    // Into the calculation being worked on, else at the end of the printed sheet.
    const target = layer.kind === 'sheet' || layer.kind === 'calc' ? layer : doc.layers[0]!;
    const text = textOf(target);
    const after = target === layer ? (currentRange()?.end ?? text.split('\n').length) : text.split('\n').length;
    const line = `${uniqueName(added.name.slice(0, 1).toUpperCase())} := ${added.call}`;
    const source = insertLineAfter(text, after, line);
    change(target.kind === 'sheet' ? { ...added.doc, source } : { ...added.doc, layers: updateLayer(added.doc.layers, target.id, { text: source }) });
    if (target !== layer) activate(target.id);
  };

  const deleteBlock = async (name: string) => {
    if (!(await askConfirm(t(ui, 'blocks.deleteConfirm', { name })))) return;
    const remaining = new Map(doc.blocks);
    remaining.delete(name);
    change({ ...doc, blocks: remaining });
  };

  const deleteLayer = async (id: string) => {
    const target = doc.layers.find((l) => l.id === id);
    // The AI notes take their conversations, memory and journal with them: the lines the AI made lose their mark.
    const asked = target?.kind === 'ai' ? t(ui, 'layers.deleteAiConfirm') : t(ui, 'layers.deleteConfirm', { name: target ? nameOf(target) : '' });
    if (!target || !isRemovable(target) || !(await askConfirm(asked))) return;
    // Pictures of the layer go with it; tables of a data layer move to another data layer.
    const files = new Map([...doc.files].filter(([path]) => !path.startsWith(`layers/${id}/`)));
    change({ ...doc, layers: removeLayer(doc.layers, id), files });
    setPanes(openPanes.filter((p) => p !== id));
    // A conversation kept in them is gone: the chat starts a new one.
    if (target.kind === 'ai') setActiveChat((all) => ({ ...all, [tab.id]: '' }));
  };

  /** A new table belongs to the active data layer, else to the first one. */
  const assignTable = (next: SheetDocument, name: string): SheetDocument => {
    const target = layer.kind === 'data' ? next.layers.find((l) => l.id === layer.id) : next.layers.find((l) => l.kind === 'data');
    if (!target || target.tables?.includes(name)) return next;
    return { ...next, layers: updateLayer(next.layers, target.id, { tables: [...(target.tables ?? []), name] }) };
  };

  /** Replaces lines of a layer; a line being edited keeps its editor over all its lines. */
  const replaceIn = (target: Layer, start: number, end: number, given: string) => {
    // An example value of the formula library written over is the user's own: the mark {example} goes.
    const lines = dropChangedExampleMarks(textOf(target).split('\n').slice(start - 1, end).join('\n'), given);
    setLayerText(target, replaceLines(textOf(target), start, end, lines), `${target.id}:line:${start}`);
    if (target.id === layer.id && editing?.start === start) setEditing({ start, end: start + lines.split('\n').length - 1 });
  };

  const pickIn = (l: Layer, statement: Statement, key: string, column?: string) => {
    const info = pickOf(statement);
    const next = info ? replacePickKey(textOf(l), info, key, column) : undefined;
    if (next !== undefined) setLayerText(l, next);
  };

  /** Shows a document in a tab of its own (or switches to it when that file is already open). */
  const openDocument = (next: SheetDocument, ref: FileRef | undefined, diagnostics: Diagnostic[] = [], blank = false, draft = false) => {
    const path = ref?.kind === 'path' ? ref.path : undefined;
    const opened = newTab<SheetDocument, FileRef>(next, firstVisible(next.layers), ref ? { ref, ...(path !== undefined ? { path } : {}) } : undefined, blank);
    const added = draft ? unsavedDraft(opened) : opened;
    setDocs((s) => openTab(s, added));
    leaveEditing();
    setNotice(diagnostics.length > 0 ? diagnostics.map((d) => formatDiagnostic(d, ui)).join(' ') : undefined);
    if (path) addRecent(path);
  };

  const switchDocument = (id: number) => {
    if (id === tab.id) return;
    setDocs((s) => ({ ...s, active: id }));
    leaveEditing();
    setNotice(undefined);
  };

  const closeDocument = async (id: number) => {
    const target = docs.tabs.find((d) => d.id === id);
    if (!target) return;
    // Unsaved: Save (then close), Don't save, or Cancel, as a word processor asks.
    if (isDirty(target)) {
      const choice = await askChoice(t(ui, 'docs.closeUnsaved', { name: docLabel(target) }), [t(ui, 'editor.save'), t(ui, 'editor.dontSave'), t(ui, 'editor.cancel')]);
      if (choice === 0 && !(await saveTab(target))) return;
      if (choice !== 0 && choice !== 1) return;
    }
    setDocs((s) => closeTab(s, id, () => newTab<SheetDocument, FileRef>(emptyDocument(t(ui, 'editor.untitled'), language), MAIN_LAYER, undefined, true)));
    leaveEditing();
  };

  const closeAllDocuments = async () => {
    for (const d of docs.tabs) await closeDocument(d.id);
  };

  const addRecent = (path: string) =>
    setRecent((list) => {
      const next = [path, ...list.filter((p) => p !== path)].slice(0, RECENT_LIMIT);
      remember(RECENT_KEY, JSON.stringify(next));
      return next;
    });

  const show = (opened: OpenedFile | undefined) => {
    if (!opened) return;
    // A file that did not end up in a tab of its own is not open here.
    if (!opened.document || !opened.ref) desktop?.setOpenFiles(openPaths ? openPaths.split('\n') : []);
    if (!opened.document) {
      setNotice([t(ui, 'editor.openFailed'), ...opened.diagnostics.map((d) => formatDiagnostic(d, ui))].join(' '));
      return;
    }
    openDocument(opened.document, opened.ref, opened.diagnostics);
  };

  // Files opened by double click or from the command line (desktop only).
  const showRef = useRef(show);
  showRef.current = show;
  // A file another window wanted to open is open here: show it.
  const revealRef = useRef((path: string) => {});
  revealRef.current = (path: string) => {
    const open = docs.tabs.find((d) => d.path !== undefined && d.path.toLowerCase() === path.toLowerCase());
    if (!open) return;
    switchDocument(open.id);
    setNotice(t(ui, 'docs.alreadyOpen'));
  };
  useEffect(() => {
    desktop?.onOpenFile((file) => void openBytes(file.name, file.bytes, { kind: 'path', path: file.path }).then((opened) => showRef.current(opened)));
    desktop?.onShowFile((path) => revealRef.current(path));
  }, []);

  // The application keeps each file in one window only; it needs to know which files are open here.
  const openPaths = docs.tabs.flatMap((d) => (d.path !== undefined ? [d.path] : [])).join('\n');
  // The first window remembers its files for the next start; closing a file forgets it.
  const firstWindow = !new URLSearchParams(location.search).has('blank');
  const restored = useRef(false);
  useEffect(() => {
    desktop?.setOpenFiles(openPaths ? openPaths.split('\n') : []);
    if (firstWindow && restored.current) remember(SESSION_KEY, JSON.stringify(openPaths ? openPaths.split('\n') : []));
  }, [openPaths]);
  useEffect(() => {
    if (!firstWindow || !desktop) return void (restored.current = true);
    void (async () => {
      const paths = sessionFiles();
      let opened = 0;
      for (const path of paths) {
        const file = await desktop!.openPath(path);
        if (!file) continue;
        showRef.current(await openBytes(file.name, file.bytes, { kind: 'path', path: file.path }));
        opened++;
      }
      // For startup.log of the desktop program: the files of the last session are open.
      console.info('[startup] restored');
      // None of them is there any more: the start screen, as at the first start.
      if (paths.length > 0 && opened === 0) setStartOpen(true);
      restored.current = true;
    })();
  }, []);

  const save = async (as = false) => void (await saveTab(tab, as));

  /**
   * Saves one document (its tab need not be the one shown): to its file, or as a new one when it has none.
   * True when it is saved; false when the person cancelled choosing a file.
   */
  const saveTab = async (which: Tab, as = false): Promise<boolean> => {
    const doc = which.history.present;
    const fileRef = which.fileRef;
    const updateTab = (f: (d: Tab) => Tab) => setDocs((s) => ({ ...s, tabs: s.tabs.map((d) => (d.id === which.id ? f(d) : d)) }));
    const setFileRef = (ref: FileRef) => updateTab((d) => ({ ...d, fileRef: ref, ...(ref.kind === 'path' ? { path: ref.path } : {}) }));
    const setSavedDoc = (saved: SheetDocument) => updateTab((d) => ({ ...d, savedDoc: saved }));
    const setHistory = (f: (h: History<SheetDocument>) => History<SheetDocument>) => updateTab((d) => ({ ...d, history: f(d.history) }));
    let size = 0;
    const target = await saveDocument(doc, as ? undefined : fileRef, (bytes) => (size = bytes.length), {
      openElsewhere: t(ui, 'docs.openElsewhere'),
      ...(which.path !== undefined ? { current: which.path } : {}),
    });
    if (size > sizeLimit * 1024 * 1024) {
      const mb = (bytes: number) => formatNumber(Math.round(bytes / 104857.6) / 10, ui);
      const items = largestParts(doc).map((p) => t(ui, 'size.largest', { name: p.name, size: mb(p.bytes) }));
      setNotice(t(ui, 'size.warning', { size: mb(size), items: items.join(', ') }));
    }
    if (target) {
      setFileRef(target);
      if (target.kind === 'path') addRecent(target.path);
    }
    // A sample saved as the user's own calculation is called by its file, without "Sample – ":
    // written once more under that title, which is no new step to undo.
    const title = target?.kind === 'path' ? savedSampleTitle(doc.manifest.title, target.path, t(ui, 'samples.prefix')) : undefined;
    if (target?.kind === 'path' && title !== undefined) {
      const renamed: SheetDocument = { ...doc, manifest: { ...doc.manifest, title } };
      await saveDocument(renamed, target, () => undefined, { openElsewhere: t(ui, 'docs.openElsewhere'), current: target.path });
      setHistory((h) => ({ ...h, present: renamed }));
      setSavedDoc(renamed);
      return true;
    }
    // In a browser without file handles the file is downloaded; it counts as saved.
    if (target || !desktop) setSavedDoc(doc);
    return !!target || !desktop;
  };

  /** Saves every unsaved document, each shown while it is saved (a new one asks for its file); false when one is not. */
  const saveAll = async (): Promise<boolean> => {
    for (const d of docs.tabs.filter(isDirty)) {
      switchDocument(d.id);
      if (!(await saveTab(d))) return false;
    }
    return true;
  };
  const saveAllRef = useRef(saveAll);
  saveAllRef.current = saveAll;
  // The window asked to close with unsaved documents and the person chose Save: all saved, then closed.
  useEffect(() => {
    desktop?.onSaveAndClose?.(() => void saveAllRef.current().then((saved) => saved && desktop?.closeWindow?.()));
  }, []);

  // Where the content stands among its revisions; its fingerprint goes into the footer of the printout.
  const [revState, setRevState] = useState<RevisionState | undefined>();
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => void revisionState(doc).then((s) => live && setRevState(s)), 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [doc]);
  // Right of the page head: who made the calculation and when it was last changed.
  const headRight = [doc.manifest.author?.trim(), formatDate(Math.floor(Date.parse(doc.manifest.modified) / 86_400_000), printCatalog)].filter(Boolean).join(' · ');
  const footer = revState
    ? revisionFooter(printCatalog, {
        hash: shortHash(revState.hash),
        ...(revState.current ? { revision: { label: revState.current.label, created: revState.current.created } } : revState.latest ? { after: revState.latest.label } : {}),
      })
    : undefined;

  /** Statements of the sheet with a line the AI made and nobody reviewed, by their first line. */
  const unreviewedAiLines = () => {
    const made = aiMadeLines(doc.source, entriesOf(doc));
    if (made.size === 0) return new Set<number>();
    return new Set(segments(doc.source, evaluation.main.sheet.statements, undefined, evaluation.main.source).filter((seg) => seg.statement !== undefined && [...made.keys()].some((line) => line >= seg.start && line <= seg.end)).map((seg) => seg.start));
  };
  /** The AI notes print as a protocol: sources and citations, proposed changes and decisions. */
  const withAiProtocol = (appendix: PrintAppendix): PrintAppendix => {
    const layer = doc.layers.find((x) => x.id === appendix.layer);
    if (appendix.kind !== 'notes' || layer?.kind !== 'ai') return appendix;
    const sources = aiSources(
      conversations,
      theorySections(doc.layers),
      linkedLibraries(doc).map((link) => ({ ...link, source: sourceText(link.source) })),
    );
    return { ...appendix, text: aiProtocol(printCatalog, { text: appendix.text, sources, entries: entriesOf(doc) }) };
  };
  /**
   * The printout of the calculation; of another state of it too (the properties being chosen, for their preview),
   * then without its appendices: the preview shows the first page.
   */
  const printoutHtml = (d: SheetDocument = doc, preview = false) => {
    const catalog = d === doc ? printCatalog : catalogFor(d.manifest.language ?? language);
    const head = d === doc ? headRight : [d.manifest.author?.trim(), formatDate(Math.floor(Date.parse(d.manifest.modified) / 86_400_000), catalog)].filter(Boolean).join(' · ');
    return withMathFont(printHtml(evaluation.main, {
      catalog,
      registry: defaultRegistry,
      title: /^[ \t]*#(?!#)[ \t]*(.+?)[ \t]*$/m.exec(d.source)?.[1] ?? d.manifest.title,
      digits: d.layout.digits,
      paper: d.layout.paper,
      orientation: d.layout.orientation,
      resolveFile,
      ...(d.manifest.author ? { subtitle: d.manifest.author } : {}),
      appendices: preview ? [] : [...appendixLayers(d.layers, evaluation, (l) => layerName(l, catalog)).map(withAiProtocol), ...blockAppendices(evaluation.main)],
      ...(footer ? { footer } : {}),
      headRight: head,
      aiLines: unreviewedAiLines(),
      style: d.layout.style ?? 'airy',
      ...(d.layout.chartStyle ? { chartStyle: d.layout.chartStyle } : {}),
      ...(d.layout.summary ? { summary: d.layout.summary } : {}),
      ...(equationNumbers(d.layout) ? { equations: equationNumbers(d.layout)! } : {}),
      ...(d.layout.verdict ? { verdict: d.layout.verdict } : {}),
      ...(d.layout.money ? { money: d.layout.money } : {}),
      ...(d.layout.headings ? { headings: d.layout.headings } : {}),
      ...(d.layout.pageNumbers ? { pageNumbers: d.layout.pageNumbers } : {}),
      ...(d.layout.derivations ? { derivations: d.layout.derivations } : {}),
    }));
  };
  /** Unreviewed AI lines: the user is asked first; they print marked, with a notice. */
  const confirmAiPrint = async () => unreviewedAiLines().size === 0 || (await askConfirm(t(ui, 'print.aiConfirm')));

  const printout = async () => {
    if (!(await confirmAiPrint())) return;
    const html = printoutHtml();
    if (desktop) {
      void desktop.print(html);
      return;
    }
    // A hidden frame opens the browser's print dialog ("Save as PDF" included).
    document.querySelector('iframe.print-frame')?.remove();
    const frame = document.createElement('iframe');
    frame.className = 'print-frame';
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
    frame.onload = () => frame.contentWindow?.print();
    frame.srcdoc = html;
    document.body.append(frame);
  };

  // ------------------------------------------------------------------------
  // Line operations used by Edit and Insert
  // ------------------------------------------------------------------------

  /** Lines of the current line: the one being edited, else the selected statement. */
  const currentRange = (): EditRange | undefined => {
    if (editing) return editing;
    const s = selected !== undefined ? result.statements[selected]?.statement : undefined;
    if (!s) return undefined;
    return segments(text, result.sheet.statements, undefined, result.source).find((seg) => seg.statement === selected);
  };

  const lineCount = text.split('\n').length;

  const insertLine = (line: string, cursor?: number, edit = true) => {
    const after = currentRange()?.end ?? lineCount;
    setSource(insertLineAfter(text, after, line));
    setEditing(edit ? { start: after + 1, end: after + 1, ...(cursor !== undefined ? { cursor } : {}) } : undefined);
  };

  /**
   * Puts pictures into a layer: after `afterLine`, else after the line being
   * edited, else at the end. The picture files go into the calculation file.
   * AI notes and data layers take no pictures; they go to the printed sheet.
   */
  const insertPictures = async (pictures: readonly IncomingPicture[], target: Layer = layer, afterLine?: number) => {
    if (pictures.length === 0) return;
    const into = target.kind === 'ai' || target.kind === 'data' ? doc.layers[0]! : target;
    const folder = into.kind === 'sheet' ? 'images/sheet' : `layers/${into.id}/images`;
    const files = new Map<string, Uint8Array>();
    const taken = (path: string) => doc.files.has(path) || files.has(path);
    const textWidth = geometry.width - geometry.margin.left - geometry.margin.right;
    const lines: string[] = [];
    for (const picture of pictures) {
      const path = picturePath(folder, picture.name || 'obrazek', picture.type, taken);
      files.set(path, picture.bytes);
      // A picture in notes flows with the text; in a calculation it gets a width to drag.
      const width = into.kind === 'sheet' || into.kind === 'calc' ? widthFor(await pixelWidth(picture), textWidth) : undefined;
      lines.push(pictureLine(captionOf(picture.name), path, width));
    }
    const current = textOf(into);
    if (into.kind === 'sources') {
      setLayerText(into, `${current.trimEnd()}\n\n${lines.join('\n\n')}\n`, undefined, files);
      return;
    }
    // Without a place given: after the row being edited or selected, else after the last row in view.
    const at = afterLine ?? (into.id === layer.id ? currentRange()?.end : undefined) ?? lastRowInView(into.id) ?? current.split('\n').length;
    setLayerText(into, insertLineAfter(current, at, lines.join('\n')), undefined, files);
    setEditing(undefined);
    reveal.current = { layer: into.id, line: at + 1 };
  };

  /** The new picture is scrolled into view and briefly highlighted. */
  const reveal = useRef<{ layer: string; line: number } | undefined>(undefined);
  useEffect(() => {
    const wanted = reveal.current;
    if (!wanted) return;
    const row = document.querySelector(`.layer-view[data-layer="${wanted.layer}"] .row[data-line="${wanted.line}"]`);
    if (!row) return;
    reveal.current = undefined;
    row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    row.classList.add('just-inserted');
    window.setTimeout(() => row.classList.remove('just-inserted'), 1600);
  });

  /**
   * Navigation (a tab of the side pane): the outline of the sheet shown, by its headings and positions with the
   * state of their checks, its checks and its problems. A click scrolls to the row and selects it.
   */
  const navigation = () => {
    const print = prints.get(layer.id);
    const checks: CheckItem[] = result.checks.map((c) => {
      const line = result.statements[c.statement]!.statement.span.line;
      return {
        line,
        label: c.label ?? `${t(printCatalog, 'checks.check')} ${line}`,
        passed: c.passed,
        evaluated: result.statements[c.statement]!.check !== undefined,
        ...(c.utilization !== undefined ? { utilization: formatUtilization(c.utilization, c.passed, ui, 3) } : {}),
      };
    });
    const headings = (print?.blocks ?? []).flatMap((b) => (b.kind === 'heading' && b.level >= 2 ? [b] : []));
    const outline: OutlineItem[] = headings.map((h, i) => {
      // Its part of the sheet: up to the next heading of its level or above.
      const end = headings.slice(i + 1).find((n) => n.level <= h.level)?.line ?? Number.POSITIVE_INFINITY;
      const own = checks.filter((c) => c.line > h.line && c.line < end);
      const state = own.length === 0 ? undefined : own.some((c) => c.evaluated && !c.passed) ? 'fail' : own.every((c) => c.evaluated) ? 'ok' : 'open';
      return { line: h.line, level: h.level, text: h.text, ...(h.number ? { number: h.number } : {}), ...(h.position ? { position: h.position } : {}), ...(state ? { state } : {}) };
    });
    const problems: ProblemItem[] = result.diagnostics
      .filter((d) => d.code !== 'I-DEPENDENCY-FAILED')
      .map((d) => ({ line: d.span.line, severity: d.severity, text: formatDiagnostic(d, ui) }))
      .sort((a, b) => a.line - b.line);
    return { outline, checks, problems };
  };
  /**
   * A new calculation from its intent (Tools, the start screen): an empty sheet, the AI pane, and a conversation
   * in which the model asks first, agrees an outline, then writes the sheet (docs/01-filozofie.md, ch. 9.3).
   */
  const startIntent = () => {
    setStartOpen(false);
    if (!isPristine(tab)) commands.get('file.new')?.run();
    setIntentFor('pending');
    choosePane('chat');
  };
  // The intent belongs to the empty sheet it was asked in, once that is the active tab.
  useEffect(() => {
    if (intentFor === 'pending' && isPristine(tab)) {
      startedChat.current[tab.id] = undefined;
      setActiveChat((all) => ({ ...all, [tab.id]: '' }));
      setIntentFor(tab.id);
    }
  }, [intentFor, tab.id]);

  /** Scrolls to the row of a line of the sheet shown (the row it is in) and selects it, briefly marked. */
  const jumpToLine = (line: number) => {
    const row = [...layerRows(layer.id)].reverse().find((r) => Number(r.dataset['line']) <= line);
    if (!row) return;
    const start = Number(row.dataset['line']);
    const index = result.statements.findIndex((s) => s.statement.span.line === start);
    if (index >= 0) setSelected(index);
    row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    row.classList.add('just-inserted');
    window.setTimeout(() => row.classList.remove('just-inserted'), 1600);
  };

  const layerRows = (layerId: string) => [...document.querySelectorAll<HTMLElement>(`.layer-view[data-layer="${layerId}"] .row[data-line]`)];
  /** Last line of the row that starts at `row` (a statement may span several lines). */
  const rowEnd = (rows: readonly HTMLElement[], row: HTMLElement, total: number) => {
    const next = rows[rows.indexOf(row) + 1];
    return next ? Number(next.dataset['line']) - 1 : total;
  };
  const lastRowInView = (layerId: string): number | undefined => {
    const view = document.querySelector(`.layer-view[data-layer="${layerId}"] .sheet-scroll`)?.getBoundingClientRect();
    const rows = layerRows(layerId);
    const last = rows
      .filter((r) => {
        const box = r.getBoundingClientRect();
        return view !== undefined && box.top >= view.top && box.bottom <= view.bottom;
      })
      .at(-1);
    const target = doc.layers.find((l) => l.id === layerId);
    return last && target ? rowEnd(rows, last, textOf(target).split('\n').length) : undefined;
  };
  /** The line after which something dropped at (x, y) goes: after the row at or above the pointer on that page. */
  const lineAtPoint = (layerId: string, x: number, y: number): number | undefined => {
    const rows = layerRows(layerId);
    const target = doc.layers.find((l) => l.id === layerId);
    if (!target || rows.length === 0) return undefined;
    const pages = [...new Set(rows.map((r) => r.closest('.page')))].filter((p): p is Element => p !== null);
    // The page under the pointer, or the last page that starts above it (pages side by side or below each other).
    const page = pages.filter((p) => {
      const box = p.getBoundingClientRect();
      return box.top <= y && box.left <= x;
    }).at(-1);
    const above = rows.filter((r) => r.closest('.page') === page && r.getBoundingClientRect().top <= y).at(-1) ?? (page ? rows.filter((r) => r.closest('.page') === page)[0] : undefined);
    return above ? rowEnd(rows, above, textOf(target).split('\n').length) : 0;
  };
  const lineAtRef = useRef(lineAtPoint);
  lineAtRef.current = lineAtPoint;

  /** Another file for an existing picture; caption and width stay. */
  const replacePictureFile = async (target: Layer, start: number, end: number) => {
    const file = await chooseFile('image/*');
    const picture = file ? await fromFile(file) : undefined;
    const current = textOf(target);
    const line = current.split('\n').slice(start - 1, end).join('\n');
    const old = parsePicture(line);
    if (!picture || !old) return;
    const folder = target.kind === 'sheet' ? 'images/sheet' : `layers/${target.id}/images`;
    const path = picturePath(folder, picture.name, picture.type, (p) => doc.files.has(p));
    // A new picture: the description of the old one does not fit it.
    const { description: _old, ...kept } = old;
    setLayerText(target, replaceLines(current, start, end, formatPicture({ ...kept, path })), undefined, new Map([[path, picture.bytes]]));
  };

  /** The canvas open in the canvas window (its path in the calculation file). */
  const [canvasEdit, setCanvasEdit] = useState<{ path: string; mode: 'inline' | 'window' } | undefined>();
  const canvasPath = canvasEdit?.path;
  /** Where a canvas is edited by default (Tools > Settings): right in the sheet, or in a large window. */
  const [canvasMode, setCanvasMode] = useState<'inline' | 'window'>(() => (stored(CANVAS_MODE_KEY) === 'window' ? 'window' : 'inline'));
  const [pythonEngine, setPythonEngine] = useState<'pyodide' | 'system'>(() => (stored(PYTHON_ENGINE_KEY) === 'system' ? 'system' : 'pyodide'));
  const [pythonAskAi, setPythonAskAi] = useState(() => stored(PYTHON_ASK_AI_KEY) === 'yes');
  const [greekCapitals, setGreekCapitals] = useState(() => stored(GREEK_CAPITALS_KEY) === 'yes');
  /** The function Help → Functions opens on (the one at the cursor when F1 was pressed). */
  const [helpFunction, setHelpFunction] = useState<string | undefined>();
  // The conversation the chat shows, by document tab; the conversations themselves are in the sheet (AI notes).
  // Absent: the latest one; '' after "New chat": a new one with the next question.
  const [activeChat, setActiveChat] = useState<Readonly<Record<string, string>>>({});
  // The id a new conversation got with its question, by tab: the answer, written later, goes into the same one.
  const startedChat = useRef<Record<string, string | undefined>>({});
  const conversations = conversationsOf(doc);
  /** The catalog of the formula library and the samples the model may ask for, in the language of the program. */
  const catalogOf = useRef<{ locale: string; text: string } | undefined>(undefined);
  const lookupCatalog = () => {
    if (catalogOf.current?.locale !== ui.locale) catalogOf.current = { locale: ui.locale, text: catalogText(catalogItems(FORMULA_LIBRARY, samples(ui.locale), ui)) };
    return catalogOf.current.text;
  };
  /** What the model sees of the sheet: for the chat, and for the memory update when a conversation ends. */
  const chatContext = () => {
    // Headings still without an id get one before the model sees them, so its citations stay valid.
    const layers = withTheoryIds(doc.layers);
    if (layers.some((x, i) => x !== doc.layers[i])) change({ ...doc, layers });
    const fromLibraries = libraries.theory();
    const memory = aiMemoryOf(doc);
    // The model learns which of its proposals the user accepted or rejected.
    const changes = entriesOf(doc);
    // Other open sheets, for reference: what the model may build on.
    const others = docs.tabs
      .filter((d) => d.id !== tab.id && d.history.present.source.trim())
      .map((d) => ({ title: d.history.present.manifest.title, source: d.history.present.source }));
    // The auxiliary calculations of this sheet (Pomocný výpočet), with what the program found in them.
    const auxiliary = doc.layers
      .filter((l) => l.kind === 'calc')
      .map((l) => {
        const result = evaluation.aux.get(l.id);
        const findings = result ? (sheetContext(nameOf(l), result).findings ?? []) : [];
        return { name: nameOf(l), source: l.text ?? '', ...(findings.length > 0 ? { findings } : {}) };
      });
    return {
      // A section both in the sources and in a library goes once, from the library.
      sheet: { ...sheetContext(doc.manifest.title, evaluation.main), ...((pickedDetail.current ?? doc.layout.detail) ? { detail: pickedDetail.current ?? doc.layout.detail } : {}), theory: withoutDuplicates(theorySections(layers), fromLibraries.sections), libraries: fromLibraries.libraries, ...(changes.length > 0 ? { changes } : {}), ...(others.length > 0 ? { others } : {}), ...(auxiliary.length > 0 ? { auxiliary } : {}) },
      languageGuide: languageGuide(),
      catalog: lookupCatalog(),
      ...(memory.trim() ? { memory } : {}),
    };
  };
  // What a proposal does to the calculation, by entry and source: evaluating a sheet is not free.
  const effects = useRef(new Map<string, ProposalEffect>());
  /** A journal entry as the change it proposes. */
  const asProposal = (e: ChangeEntry): ChangeProposal => ({ from: e.from, to: e.to, ...(e.insert ? { insert: true } : {}), lines: e.after });
  /** Whether a proposal still finds its lines as they were when it was proposed. */
  const fitsIn = (source: string, e: ChangeEntry) => {
    const now = replacedLines(source, asProposal(e));
    return !!e.before && !!now && now.length === e.before.length && now.every((l, i) => l === e.before![i]);
  };
  /**
   * The sheet proposals go into: a correction of an accepted proposal goes into the sheet without that one's lines
   * (they are taken out when it is accepted), when it fits there; else into the sheet as it is.
   */
  const baseOf = (present: SheetDocument, entries: readonly ChangeEntry[]): { source: string; reverted: string[] } => {
    const replaces = [...new Set(entries.flatMap((e) => e.replaces ?? []))];
    if (replaces.length === 0 || entries.length === 0) return { source: present.source, reverted: [] };
    const without = withoutReplaced(present.source, { ...entries[0]!, replaces }, entriesOf(present));
    return without.reverted.length > 0 && entries.every((e) => fitsIn(without.source, e)) ? without : { source: present.source, reverted: [] };
  };
  /** The accepted entries a correction took out of the sheet, marked so. */
  const replacedEntries = (present: SheetDocument, ids: readonly string[], when: string): ChangeEntry[] =>
    entriesOf(present)
      .filter((e) => ids.includes(e.id))
      .map((e) => ({ ...e, replacedBy: when }));
  const proposalViews = (entries: readonly ChangeEntry[]): ProposalView[] =>
    entries.map((entry) => {
      const base = entry.state === 'open' && !entry.replacedBy ? baseOf(doc, [entry]) : { source: doc.source, reverted: [] };
      const now = replacedLines(base.source, asProposal(entry));
      const fits = !entry.before || !now ? 'missing' : now.length === entry.before.length && now.every((l, i) => l === entry.before![i]) ? 'yes' : 'stale';
      if (entry.state !== 'open' || entry.replacedBy || fits !== 'yes') return { entry, fits };
      const key = `${entry.id}\u0000${doc.source}`;
      let effect = effects.current.get(key);
      if (!effect) {
        const changed = evaluateDocument({ ...doc, source: applyProposal(base.source, asProposal(entry)) }, defaultRegistry).result;
        effect = proposalEffect(evaluation.main, changed);
        effects.current.set(key, effect);
      }
      return { entry, fits, effect, ...(base.reverted.length > 0 ? { replacing: base.reverted.length } : {}) };
    });
  /** Accepts a proposal (the calculation changes, as one step to undo) or rejects it; both go into the journal. */
  const decideProposal = (entryId: string, accept: boolean) =>
    changeWith((present) => {
      const entry = entriesOf(present).find((e) => e.id === entryId);
      if (!entry || entry.state !== 'open' || entry.replacedBy) return present;
      const decided = new Date().toISOString();
      if (!accept) return withEntries(present, [{ ...entry, state: 'rejected', decided }]);
      // A correction: the lines of the accepted proposal it corrects go out first.
      const base = baseOf(present, [entry]);
      // The lines changed since it was proposed: it no longer fits, nothing is changed.
      if (!fitsIn(base.source, entry)) return present;
      const source = applyProposal(base.source, asProposal(entry));
      // The other open proposals follow their lines: they were made against the sheet before this one went in.
      const others = shiftedEntries(present.source, source, entriesOf(present).filter((e) => e.id !== entry.id && !base.reverted.includes(e.id)));
      return withEntries({ ...present, source }, [...others, { ...entry, state: 'accepted', decided }, ...replacedEntries(present, base.reverted, decided)]);
    });
  /** Lines an open proposal only puts in, put after another line of the sheet (0: at the top) before it is decided. */
  const moveProposal = (entryId: string, after: number) =>
    changeWith((present) => {
      const entry = entriesOf(present).find((e) => e.id === entryId);
      const last = present.source.split('\n').length;
      if (!entry || entry.state !== 'open' || entry.replacedBy || !entry.insert) return present;
      const line = Math.max(0, Math.min(after, last));
      return line === entry.from ? present : withEntries(present, [{ ...entry, from: line, to: line, before: [] }]);
    });
  /** Open proposals that still fit the sheet, by id. */
  const fittingOpen = (present: SheetDocument, ids: readonly string[]) =>
    entriesOf(present).filter((e) => ids.includes(e.id) && e.state === 'open' && !e.replacedBy && fitsIn(baseOf(present, [e]).source, e));
  /** The open proposals of the answer at a turn of the chat: whether they go together, and what they do together. */
  const answerProposals = (turn: number): AnswerProposals | undefined => {
    if (!chat) return undefined;
    const open = fittingOpen(
      doc,
      entriesOf(doc)
        .filter((e) => e.id.startsWith(`${chat.id}:${turn}:`))
        .map((e) => e.id),
    );
    if (open.length === 0) return undefined;
    const together = applyProposals(baseOf(doc, open).source, open.map(asProposal));
    if (together === undefined || open.length < 2) return { ids: open.map((e) => e.id), together: together !== undefined };
    const key = `${open.map((e) => e.id).join('|')}\u0000${doc.source}`;
    let effect = effects.current.get(key);
    if (!effect) {
      effect = proposalEffect(evaluation.main, evaluateDocument({ ...doc, source: together }, defaultRegistry).result);
      effects.current.set(key, effect);
    }
    return { ids: open.map((e) => e.id), together: true, effect };
  };
  /** Accepts the proposals of an answer together: one step to undo. */
  const acceptAll = (ids: readonly string[]) =>
    changeWith((present) => {
      const open = fittingOpen(present, ids);
      const base = baseOf(present, open);
      const source = open.length === ids.length ? applyProposals(base.source, open.map(asProposal)) : undefined;
      if (source === undefined) return present;
      const decided = new Date().toISOString();
      const others = shiftedEntries(present.source, source, entriesOf(present).filter((e) => !open.includes(e) && !base.reverted.includes(e.id)));
      return withEntries({ ...present, source }, [...others, ...open.map((e) => ({ ...e, state: 'accepted' as const, decided })), ...replacedEntries(present, base.reverted, decided)]);
    });
  /**
   * The calculation copied into a new tab with the proposals applied there; this
   * sheet stays as it is and its journal says where they went. The copy keeps the
   * tables, layers, libraries and conversations, not the revisions (they belong
   * to this sheet), and is unsaved.
   */
  const toNewSheet = (ids: readonly string[]) => {
    const open = fittingOpen(doc, ids);
    const source = open.length === ids.length ? applyProposals(baseOf(doc, open).source, open.map(asProposal)) : undefined;
    if (source === undefined) return;
    const decided = new Date().toISOString();
    const title = t(ui, 'proposal.copyTitle', { title: doc.manifest.title });
    change(withEntries(doc, open.map((e) => ({ ...e, state: 'accepted' as const, decided, copiedTo: title }))));
    const copy = withEntries({ ...doc, manifest: { ...doc.manifest, title, created: decided, modified: decided }, source, revisions: [] }, open.map((e) => ({ ...e, state: 'accepted' as const, decided })));
    const added = newTab<SheetDocument, FileRef>(copy, firstVisible(copy.layers));
    // Unsaved: it has no file yet.
    setDocs((s) => openTab(s, { ...added, savedDoc: emptyDocument(title, language) }));
    leaveEditing();
    setNotice(t(ui, 'proposal.copyNotice', { title }));
  };
  /** The new calculations the answer at a turn wrote, with what each computes. */
  const newSheetViews = (turn: number): NewSheetView[] => {
    if (!chat) return [];
    return newSheetsOf(doc)
      .filter((e) => e.id.startsWith(`${chat.id}:${turn}:`))
      .map((entry) => {
        const key = `${entry.id}\u0000sheet\u0000${doc.tables.size}`;
        let effect = effects.current.get(key);
        if (!effect) {
          const empty = evaluateDocument({ ...doc, source: '' }, defaultRegistry).result;
          effect = proposalEffect(empty, evaluateDocument({ ...doc, source: entry.lines.join('\n') }, defaultRegistry).result);
          effects.current.set(key, effect);
        }
        return { entry, effect };
      });
  };
  /**
   * A new calculation the model wrote, opened in a new tab: this sheet's tables,
   * layers, theory and conversations go with it (its lines may use them), not its
   * revisions or the model's memory of it. All its lines carry the AI mark until
   * reviewed; this sheet's journal says it was opened.
   */
  const openNewSheet = (entryId: string) => {
    const entry = newSheetsOf(doc).find((e) => e.id === entryId);
    if (!entry) return;
    const decided = new Date().toISOString();
    const title = entry.title.trim() || t(ui, 'newSheet.untitled');
    change(withEntries(doc, [{ ...entry, state: 'accepted', decided, copiedTo: title }]));
    const files = new Map([...doc.files].filter(([path]) => !/^layers\/[^/]+\/entries\.json$/.test(path)));
    const base = withAiMemory({ ...doc, manifest: { ...doc.manifest, title, created: decided, modified: decided }, source: entry.lines.join('\n'), revisions: [], files }, '');
    const made: ChangeEntry = { id: `${entry.id}:lines`, kind: 'change', time: entry.time, ...(entry.model ? { model: entry.model } : {}), ...(entry.conversation ? { conversation: entry.conversation } : {}), from: 0, to: 0, insert: true, before: [], after: entry.lines, state: 'accepted', decided };
    const copy = withEntries(base, [made]);
    const added = newTab<SheetDocument, FileRef>(copy, firstVisible(copy.layers));
    setDocs((s) => openTab(s, { ...added, savedDoc: emptyDocument(title, language) }));
    leaveEditing();
    setNotice(t(ui, 'newSheet.notice', { title }));
  };
  /** A person reviewed the lines an accepted change brought: they lose their AI mark. */
  const reviewProposal = (entryId: string) =>
    changeWith((present) => {
      const entry = entriesOf(present).find((e) => e.id === entryId);
      return entry && entry.state === 'accepted' && !entry.reviewed ? withEntries(present, [{ ...entry, reviewed: new Date().toISOString() }]) : present;
    });
  /** The AI notes with this change in view. */
  const showProposal = (entryId: string) => {
    const ai = doc.layers.find((x) => x.kind === 'ai');
    if (!ai) return;
    activate(ai.id);
    window.setTimeout(() => document.querySelector(`.layer-view.active [data-proposal="${CSS.escape(entryId)}"]`)?.scrollIntoView({ block: 'center' }), 100);
  };
  /** Lines of the sheet the AI made and nobody reviewed yet, with the tooltip of their mark. */
  const aiMarks = (source: string) => {
    const made = aiMadeLines(source, entriesOf(doc));
    const when = (iso: string | undefined) => (iso ? new Intl.DateTimeFormat(ui.locale, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso)) : '');
    return new Map([...made].map(([line, e]) => [line, { id: e.id, title: t(ui, 'aiMark.title', { model: e.model ?? 'AI', when: when(e.decided) }) }] as const));
  };
  // A memory update running, by tab: one at a time.
  const remembering = useRef<Record<string, boolean>>({});
  /**
   * When a conversation ends (New chat, the AI switched off, a while without a
   * question), the model rewrites the sheet's memory from it (ch. 9.7). In the
   * background; the result lands in the tab where the conversation was held.
   */
  const rememberConversation = (conversation: Conversation | undefined) => {
    // A conversation of an AI from outside (MCP) is not the chat's: its model keeps its own memory.
    if (!desktop || !aiOn || !conversation || conversation.provider === 'mcp' || remembering.current[tab.id]) return;
    if ((conversation.remembered ?? 0) >= conversation.turns.length || !conversation.turns.some((t) => t.role === 'assistant')) return;
    const provider = providerById(aiSettings.provider);
    if (!provider) return;
    const tabId = tab.id;
    const turns = conversation.turns;
    remembering.current[tabId] = true;
    const { sheet, languageGuide: guide, memory, catalog } = chatContext();
    void desktop
      .aiMemory({
        // The same briefing as the chat: a server keeps one conversation read, and a request that starts otherwise
        // makes it read the whole conversation again at the next question (minutes on a local model).
        catalog,
        python: true,
        ...(conversation.intent ? { intent: true } : {}),
        id: `memory-${conversation.id}-${turns.length}`,
        provider: provider.id,
        model: aiSettings.model,
        ...(aiSettings.url ? { url: aiSettings.url } : {}),
        language: ui.locale,
        sheet,
        languageGuide: guide,
        turns: turns.map((t) => ({ role: t.role, text: t.text, ...(t.sent ? { sent: t.sent } : {}), ...(t.reasoning ? { reasoning: t.reasoning } : {}) })),
        ...(memory ? { memory } : {}),
        ...(aiSettings.context ? { context: aiSettings.context } : {}),
        ...(conversation.window ? { window: conversation.window } : {}),
      })
      .then((result) => {
        if (!result.ok) return;
        changeWith((present) => {
          const now = conversationsOf(present).find((c) => c.id === conversation.id);
          const marked = now ? withConversation(present, { ...now, remembered: turns.length }) : present;
          return withAiMemory(marked, cleanMemory(result.text));
        }, 'ai-memory');
      })
      .catch(() => undefined)
      .finally(() => {
        remembering.current[tabId] = false;
      });
  };
  // A while without a question ends the conversation too.
  useEffect(() => {
    if (!aiOn || !chat || (chat.remembered ?? 0) >= chat.turns.length) return;
    const timer = window.setTimeout(() => rememberConversation(chat), IDLE_ENDS_CONVERSATION);
    return () => window.clearTimeout(timer);
  });
  // Conversations that never made it into the memory (the program was closed before
  // they ended) are taken in once the AI is on again: one at a time, each tried once.
  const caughtUp = useRef(new Set<string>());
  useEffect(() => {
    if (!aiOn || remembering.current[tab.id]) return;
    const pending = conversations.find((c) => {
      const last = Date.parse(c.turns[c.turns.length - 1]?.time ?? '');
      return (c.remembered ?? 0) < c.turns.length && c.turns.some((t) => t.role === 'assistant') && !(Date.now() - last < IDLE_ENDS_CONVERSATION) && !caughtUp.current.has(`${c.id}:${c.turns.length}`);
    });
    if (!pending) return;
    caughtUp.current.add(`${pending.id}:${pending.turns.length}`);
    rememberConversation(pending);
  });
  const chatId = activeChat[tab.id];
  const chat = chatId === '' ? undefined : (conversations.find((c) => c.id === chatId) ?? (chatId === undefined ? conversations[conversations.length - 1] : undefined));
  // The sources layer being saved as a theory library.
  const [libraryLayer, setLibraryLayer] = useState<string>();
  const [aiSettings, setAiSettings] = useState<AiSettings>(() => {
    try {
      return parseAiSettings(JSON.parse(stored(AI_SETTINGS_KEY) ?? 'null'));
    } catch {
      return DEFAULT_AI_SETTINGS;
    }
  });
  const openCanvas = (path: string, mode: 'inline' | 'window' = canvasMode) => {
    // Whatever was selected in the sheet steps back while the drawing is edited.
    setSelected(undefined);
    setEditing(undefined);
    setCanvasEdit({ path, mode });
  };
  const saveCanvas = (path: string, scene: CanvasScene, files: ReadonlyMap<string, Uint8Array>) =>
    change({ ...doc, files: new Map([...doc.files, ...files, [path, writeScene(scene)]]) });
  const canvasEditor = (path: string, mode: 'inline' | 'window') => (
    <CanvasEditor
      key={`${mode}:${path}`}
      mode={mode}
      fonts={systemFonts}
      scene={drivenScene(readScene(doc.files.get(path)), liveValues.lengthOf).scene}
      language={ui.locale}
      ask={ask}
      chooseImage={() => chooseFile('image/*')}
      area={() => document.querySelector('.layer-view.active .sheet-scroll')?.getBoundingClientRect()}
      resolveFile={resolveFile}
      values={liveValues}
      folder={path.replace(/\.json$/, '')}
      taken={(p) => doc.files.has(p)}
      onDone={(scene, files) => {
        saveCanvas(path, scene, files);
        setCanvasEdit(undefined);
      }}
      onCancel={() => setCanvasEdit(undefined)}
      onExpand={(scene, files) => {
        saveCanvas(path, scene, files);
        setCanvasEdit({ path, mode: 'window' });
      }}
    />
  );

  /** Insert > Canvas: an empty drawing as wide as the text, put in like a picture, opened at once. */
  const insertCanvas = (given?: CanvasScene) => {
    const into = layer.kind === 'sheet' || layer.kind === 'calc' ? layer : doc.layers[0]!;
    let n = 1;
    while (doc.files.has(`canvases/platno-${n}.json`)) n++;
    const path = `canvases/platno-${n}.json`;
    const textWidth = geometry.width - geometry.margin.left - geometry.margin.right;
    const scene = given ?? emptyScene(Math.round(textWidth * 0.9), Math.round(textWidth * 0.45));
    const current = textOf(into);
    const at = (into.id === layer.id ? currentRange()?.end : undefined) ?? lastRowInView(into.id) ?? current.split('\n').length;
    setLayerText(into, insertLineAfter(current, at, formatPicture({ caption: '', path, width: 90 })), undefined, new Map([[path, writeScene(scene)]]));
    setEditing(undefined);
    reveal.current = { layer: into.id, line: at + 1 };
    openCanvas(path);
  };

  /** Insert > Beam scheme, Section: a ready drawing with driving dimensions, by the names the sheet has. */
  const insertSketch = (kind: 'beam' | 'section') => {
    const first = (names: readonly string[]) => names.find((name) => liveValues(name) !== undefined);
    if (kind === 'beam') insertCanvas(beamSketch(first(['L', 'l', 'L_1', 'L_p', 'l_1']) ?? 'L', first(['q', 'q_d', 'q_Ed', 'g', 'p'])));
    else insertCanvas({ ...sectionSketch({ h: 'h', b: 'b', t_w: 't_w', t_f: 't_f' }), scale: 200 });
  };

  /** File > Import > SMath: a new sheet as a draft, the original inside it, what was found said at once. */
  const importSmathFile = async () => {
    const file = await chooseFile('.sm');
    if (!file) return;
    try {
      const { document: draft, report } = importedSmath(file.name, new Uint8Array(await file.arrayBuffer()), language);
      // Made here and in no file yet: closing it asks, as for any unsaved work.
      openDocument(draft, undefined, [], false, true);
      setImportReport(report);
    } catch (error) {
      setNotice(t(ui, 'import.broken', { reason: error instanceof Error ? error.message : String(error) }));
    }
  };

  const insertPictureFile = async () => {
    const file = await chooseFile('image/*');
    const picture = file ? await fromFile(file) : undefined;
    if (picture) await insertPictures([picture]);
  };

  const uniqueName = (base: string) => {
    const names = new Set(result.statements.flatMap((r) => (r.statement.kind === 'definition' ? [r.statement.name] : [])));
    let n = 1;
    while (names.has(`${base}_${n}`)) n++;
    return `${base}_${n}`;
  };

  const insert = (kind: 'text' | 'definition' | 'check' | 'pick' | 'pageBreak' | 'clear' | 'sheetTable') => {
    switch (kind) {
      case 'sheetTable': {
        // A table in the sheet (measured points): opened as a grid to fill in.
        const after = currentRange()?.end ?? lineCount;
        const lines = [`table ${uniqueName('Tabulka')}:`, '    | x [m] | y [kN] |', '    |       |        |'];
        setSource(insertLineAfter(text, after, lines.join('\n')));
        setEditing({ start: after + 1, end: after + lines.length });
        return;
      }
      case 'text':
        return insertLine('""', 1);
      case 'definition':
        // Into the line being edited at the cursor; a new line only when none is edited.
        if (document.querySelector('textarea.row-editor') && !textFormat) return insertSymbol(':=');
        return insertLine(`${uniqueName('x')} := `);
      case 'check':
        return insertLine('check "": ', 7);
      case 'pick': {
        const table = tables[0];
        if (!table) return setPane('tables');
        const key = table.rows.length > 0 ? rowLabel(table, 0) : '';
        return insertLine(`${uniqueName('r')} := pick(${table.name}, "${key}")`);
      }
      case 'pageBreak':
        return insertLine('@page', undefined, false);
      case 'clear':
        return insertLine('@clear', undefined, false);
    }
  };

  // Formulas of the library: lines put in after a line of the layer, with what the sheet has above it.
  const formulaLanguage = printCatalog.locale.startsWith('cs') ? 'cs' : 'en';
  const uiLanguage = ui.locale.startsWith('cs') ? 'cs' : 'en';
  const putFormulaLines = (lines: readonly string[], after: number) => {
    setSource(insertLineAfter(text, after, lines.join('\n')));
    setEditing(undefined);
    reveal.current = { layer: layer.id, line: after + lines.length };
  };
  const favouriteEntries = favourites.map((id) => FORMULA_LIBRARY.find((e) => e.id === id)).filter((e): e is Entry => !!e);
  // The right button on a line: each favourite with its quantities, the formula rearranged for the one chosen.
  const formulaMenu = (after: number): MenuItem[] =>
    favouriteEntries.length === 0
      ? []
      : [
          {
            kind: 'submenu',
            label: t(ui, 'formulaLib.menu'),
            items: [
              ...favouriteEntries.map((e): MenuItem => ({
                kind: 'submenu',
                label: libraryText(e.title, uiLanguage),
                items: Object.keys(e.quantities).map((q): MenuItem => ({
                  kind: 'action',
                  label: `${q}  ${libraryText(e.quantities[q]!.name, uiLanguage)}`,
                  run: () => putFormulaLines(insertion(e, q, sheetNames(result, after), formulaLanguage).lines, after),
                })),
              })),
              { kind: 'separator' },
              {
                kind: 'action',
                label: t(ui, 'formulaLib.more'),
                run: () => {
                  setFormulaShown(undefined);
                  setDialog('insertFormula');
                },
              },
            ],
          },
        ];

  // The "/" menu of an empty line: lines to write (‸ is the cursor) and actions of the program.
  const insertChoices: InsertChoice[] = [
    { id: 'definition', icon: '≔', label: t(ui, 'insertMenu.definition'), example: 'M_Ed := q·L²/8', template: '‸ := ', keywords: 'definition value formula hodnota vzorec' },
    { id: 'check', icon: '✓', label: t(ui, 'insertMenu.check'), example: 'check "Ohyb": σ ≤ f_y', template: 'check "‸": ', keywords: 'check kontrola podmínka condition' },
    { id: 'solve', icon: 'x=?', label: t(ui, 'insertMenu.solve'), example: 'solve L: M_Ed == q·L²/8', template: 'solve ‸: ', keywords: 'solve equation rovnice' },
    { id: 'sheetTable', icon: '▦', label: t(ui, 'insertMenu.sheetTable'), example: 'table Body: | x [m] | y [kN] |', keywords: 'table tabulka' },
    { id: 'position', icon: 'Pos', label: t(ui, 'insertMenu.position'), example: '## Sloup S1 {pos}', template: '## ‸ {pos}', keywords: 'position pozice' },
    { id: 'heading', icon: 'H', label: t(ui, 'insertMenu.heading'), example: '## Zatížení', template: '## ‸', keywords: 'heading section oddíl' },
    { id: 'text', icon: '¶', label: t(ui, 'insertMenu.text'), example: '"Komentář k výpočtu"', template: '"‸"', keywords: 'text comment komentář poznámka' },
    { id: 'chart', icon: '∿', label: t(ui, 'insertMenu.chart'), example: 'plot(M(x), x: 0 m .. L)', keywords: 'chart plot graf' },
    { id: 'picture', icon: '▣', label: t(ui, 'insertMenu.picture'), example: '![Schéma](images/schema.png)', keywords: 'picture image obrázek' },
    { id: 'canvas', icon: '✎', label: t(ui, 'insertMenu.canvas'), example: t(ui, 'insertMenu.canvasExample'), keywords: 'canvas sketch drawing plátno náčrt' },
    { id: 'function', icon: 'f(x)', label: t(ui, 'insertMenu.function'), example: 'interpolate(…), integral(…)', keywords: 'function funkce' },
    { id: 'formula', icon: 'σ=', label: t(ui, 'formulaLib.slash'), example: 'σ := M/W | MPa', keywords: 'formula library vzorec knihovna' },
    // Favourite formulas by their title: "/ohyb" finds the bending stress, Enter opens the dialog on it.
    ...favouriteEntries.map((e): InsertChoice => ({ id: `formula:${e.id}`, icon: '★', label: libraryText(e.title, uiLanguage), example: e.formula.replace('==', '='), keywords: `${Object.keys(e.quantities).join(' ')} ${e.title.en}` })),
    { id: 'fit', icon: '≈', label: t(ui, 'insertMenu.fit'), example: 'fit(Body.y, x: Body.x, kind: "poly2")', keywords: 'fit curve proložení křivka' },
    { id: 'pick', icon: '→', label: t(ui, 'insertMenu.pick'), example: 'profil := pick(Profily, "IPE 200")', keywords: 'pick row table řádek tabulka výběr' },
    { id: 'relation', icon: '⇔', label: t(ui, 'insertMenu.relation'), example: 'relation F == m·a', template: 'relation ‸ == ', keywords: 'relation vztah' },
    { id: 'derive', icon: '⊢', label: t(ui, 'insertMenu.derive'), example: 'derive x == m·L/(M + m)', template: 'derive ‸ == ', keywords: 'derive derivation odvození' },
    { id: 'pageBreak', icon: '↵', label: t(ui, 'insertMenu.pageBreak'), example: '@page', template: '@page‸', keywords: 'page break stránka strana' },
  ];
  const insertAction = (choice: InsertChoice) => {
    switch (choice.id) {
      case 'sheetTable':
        return insert('sheetTable');
      case 'pick':
        return insert('pick');
      case 'chart':
        return setDialog('chart');
      case 'picture':
        return void insertPictureFile();
      case 'canvas':
        return insertCanvas();
      case 'function':
        return setDialog('insertFunction');
      case 'formula':
        setFormulaShown(undefined);
        return setDialog('insertFormula');
      case 'fit':
        return commands.get('insert.fit')?.run();
    }
    if (choice.id.startsWith('formula:')) {
      setFormulaShown(choice.id.slice('formula:'.length));
      setDialog('insertFormula');
    }
  };
  const insertMenu = { title: t(ui, 'insertMenu.title'), empty: t(ui, 'insertMenu.empty'), choices: insertChoices, onAction: insertAction };

  // A check in Python from the sources: run where the settings say (Python of the computer only when
  // the user lets it, each time), its results set beside the values of the sheet.
  /** The words of the question the program asks before Python of the computer runs a script. */
  const pythonAsk = () => ({ message: t(ui, 'python.confirmSystem'), run: t(ui, 'python.run'), cancel: t(ui, 'dlg.cancel'), more: t(ui, 'python.moreLines') });
  const pythonRunner: PythonRunner | undefined = desktop
    ? async (code) => {
        const raw = await desktop!.runPython(code, pythonEngine, pythonAsk());
        if (raw.declined) return undefined;
        const { output, results } = readOutput(raw.stdout);
        // A failed script shows its whole traceback below the last line of it.
        const shown = [output, raw.ok ? '' : raw.stderr.trim()].filter(Boolean).join('\n');
        return { ok: raw.ok, output: shown, ...(raw.error ? { error: raw.error } : {}), results, engine: raw.engine, ms: raw.ms, comparisons: compareWithSheet(results, evaluation.main) };
      }
    : undefined;

  /** The sheet an answer is about: a new sheet it writes, else this one with the changes it proposes; undefined when it proposes none. */
  const proposedSource = (answer: string): string | undefined => {
    const written = parseNewSheets(answer)[0];
    const proposed = written ? written.lines.join('\n') : applyProposals(doc.source, parseProposals(answer));
    return proposed !== undefined && proposed !== doc.source ? proposed : undefined;
  };
  /**
   * The sheet an answer proposes, evaluated: the problems its changes bring (not those the sheet had),
   * and the numbers its new text claims without the sheet computing them.
   */
  const checkProposedSheet = (answer: string): SheetCheck | undefined => {
    const proposed = proposedSource(answer);
    if (proposed === undefined) return undefined;
    const sheet = evaluateDocument({ ...doc, source: proposed }, defaultRegistry).result;
    const lineOf = (source: string, d: Diagnostic) => (d.span ? (source.split('\n')[d.span.line - 1] ?? '') : '');
    const had = new Set(evaluation.main.diagnostics.map((d) => `${d.code}|${lineOf(doc.source, d).trim()}`));
    const problems = sheet.diagnostics
      .filter((d) => d.severity !== 'info' && !had.has(`${d.code}|${lineOf(proposed, d).trim()}`))
      .map((d) => ({ line: lineOf(proposed, d), message: formatDiagnostic(d, ui), code: d.code }));
    // The lines the answer adds; the numbers of their text are to come from the sheet, the assignment or the theory.
    const present = new Map<string, number>();
    for (const line of doc.source.split('\n')) present.set(line, (present.get(line) ?? 0) + 1);
    const added = proposed.split('\n').filter((line) => {
      const n = present.get(line) ?? 0;
      if (n > 0) present.set(line, n - 1);
      return n === 0;
    });
    const values = [...sheet.values.values(), ...sheet.statements.flatMap((s) => (s.solutions ?? []).map((x) => x.value))].flatMap((v) => (v?.type === 'quantity' ? [v.si] : []));
    const written = [doc.source, ...doc.layers.map((l) => l.text ?? ''), ...added.map((line) => line.replace(/"[^"\n]*"/g, ''))];
    // Python written into the sheet: said first, it belongs in a python block (text lines do not count).
    const python = pythonLines(added.filter((line) => !line.trim().startsWith('"')));
    // Checks that do not pass with the changes, and did pass (or were not) before: the calculation or the check is wrong.
    const failing = (result: typeof sheet, source: string) =>
      result.checks.filter((c) => c.passed === false && result.statements[c.statement]?.status === 'ok').map((c) => ({ label: c.label ?? '', line: source.split('\n')[(result.statements[c.statement]?.statement.span.line ?? 0) - 1] ?? '' }));
    const before = new Set(failing(evaluation.main, doc.source).map((f) => `${f.label}|${f.line.trim()}`));
    const failed = failing(sheet, proposed).filter((f) => !before.has(`${f.label}|${f.line.trim()}`));
    return { problems, numbers: loneNumbers(added.flatMap(proseOf), values, written), ...(python.length > 0 ? { python } : {}), ...(failed.length > 0 ? { failed } : {}) };
  };
  /**
   * A check in Python of an answer of the AI: run where the settings say, its results set beside the
   * sheet with the changes the answer proposes applied (the check may be of the calculation it proposes).
   */
  const runAnswerCheck = async (code: string, answer: string): Promise<CheckReport> => {
    const proposed = proposedSource(answer);
    const sheet = proposed !== undefined ? evaluateDocument({ ...doc, source: proposed }, defaultRegistry).result : evaluation.main;
    // The calculation first, its check after: a check of names the sheet has none of is not run.
    const names = reportedNames(code);
    if (names.length > 0 && !names.some((name) => sheetHas(sheet, name))) return { ok: true, output: '', rows: [], postponed: names };
    // The built-in Python asks only when the user wants it so (Python of the computer asks itself, in the program).
    if (pythonEngine === 'pyodide' && pythonAskAi && !(await askConfirm(t(ui, 'python.confirmAi')))) return { ok: false, output: '', rows: [], declined: true };
    const raw = await desktop!.runPython(code, pythonEngine, pythonAsk());
    if (raw.declined) return { ok: false, output: '', rows: [], declined: true };
    const { output, results } = readOutput(raw.stdout);
    const number = (v: number) => formatNumber(v, ui, { digits: 6 }).replace('-', '−');
    const rows = compareWithSheet(results, sheet).map((c) => ({
      name: c.name,
      ...(c.kalketa ? { kalketa: `${number(c.kalketa.value)}${unitGap(c.kalketa.unit)}${c.kalketa.unit}`.trim() } : {}),
      python: `${number(c.python.value)}${unitGap(c.python.unit)}${c.python.unit}`.trim(),
      ...(c.difference !== undefined ? { difference: c.difference } : {}),
      state: c.state,
      ...(isRoundResult(c.python.value) ? { round: true } : {}),
    }));
    return { ok: raw.ok, ...(raw.error ? { error: raw.error } : {}), output: [output, raw.ok ? '' : raw.stderr.trim()].filter(Boolean).join('\n'), rows };
  };
  /** A level of detail picked from the model's question: kept in the calculation, so it is not asked again. */
  const keepChoice = (choice: ChoiceBlock, value: string) => {
    if (choice.key !== 'detail' || !(DETAIL_LEVELS as readonly string[]).includes(value)) return;
    const detail = value as (typeof DETAIL_LEVELS)[number];
    // The answer goes to the model at once, before the calculation takes the level: its briefing has it from here.
    pickedDetail.current = detail;
    change({ ...doc, layout: { ...doc.layout, detail } });
  };
  /** The layer a note of the model goes into: the AI notes, or the sources (made when there is none). */
  const noteLayer = (layers: readonly Layer[], note: NoteBlock) => layers.find((l) => l.kind === (note.target === 'ai' ? 'ai' : 'sources'));
  const noteIsKept = (note: NoteBlock) => (noteLayer(doc.layers, note)?.text ?? '').includes(noteText(note).trim());
  const keepNote = (note: NoteBlock) => {
    changeWith((present) => {
      let layers: readonly Layer[] = note.target === 'ai' ? withAiLayer(present.layers) : present.layers;
      if (!noteLayer(layers, note)) layers = addLayer(layers, 'sources', note.title || t(ui, 'check.heading')).layers;
      const own = noteLayer(layers, note)!;
      const before = (own.text ?? '').trimEnd();
      return { ...present, layers: updateLayer(layers, own.id, { text: `${before ? `${before}\n\n` : ''}${noteText(note)}` }) };
    });
  };
  /**
   * A check of an answer kept in the layer of checks in Python (made when the sheet has none): apart from the theory
   * of the sources and from the auxiliary calculations, nothing of it flows into the sheet; it can be run there again.
   */
  const keepCheck = (code: string) => {
    changeWith((present) => {
      const own = present.layers.find((l) => l.kind === 'python');
      const added = own ? undefined : addLayer(present.layers, 'python', t(ui, 'layer.kind.python'));
      const layers = added?.layers ?? present.layers;
      const id = own?.id ?? added!.id;
      const before = (layers.find((l) => l.id === id)?.text ?? '').trimEnd();
      const fence = '`'.repeat(3);
      // The same script kept twice (two clicks, or the model sent it again unchanged) is kept once.
      if (before.includes(`${fence}python\n${code}\n${fence}`)) return present;
      // Numbered and named by what it checks (its first comment, else the quantities it reports): among dozens of
      // checks, the one wanted is found by its heading (also in the Navigation).
      const n = (before.match(/^## /gm) ?? []).length + 1;
      const names = reportedNames(code);
      const title = checkTitle(code) ?? (names.length > 0 ? names.join(', ') : t(ui, 'check.heading'));
      const when = new Intl.DateTimeFormat(ui.locale, { dateStyle: 'short' }).format(new Date());
      const about = names.length > 0 ? `${t(ui, 'check.verifies', { names: names.join(', '), when })}\n\n` : '';
      return { ...present, layers: updateLayer(layers, id, { text: `${before ? `${before}\n\n` : ''}## ${n}. ${title}\n\n${about}${fence}python\n${code}\n${fence}\n` }) };
    });
    setNotice(t(ui, 'check.kept'));
  };

  // Insert > Fit a curve…: the edits tried on the layer by a calculation of their own, so the
  // open sheet is not disturbed; the lines they write and the charts with the curve are the preview.
  // A level of detail just picked in the chat, until the calculation has it (then the calculation's own counts).
  const pickedDetail = useRef<(typeof DETAIL_LEVELS)[number] | undefined>(undefined);
  useEffect(() => {
    pickedDetail.current = undefined;
  }, [doc.layout.detail]);
  const fitSessions = useRef<LayerSessions | undefined>(undefined);
  const [chartLook, setChartLook] = useState<{ readonly chart: Extract<PrintBlock, { kind: 'chart' }>; write(style: string | undefined): void } | undefined>();
  const [fitEdit, setFitEdit] = useState<{ readonly choice: FitChoice; readonly start: number; readonly end: number } | undefined>();
  const previewFit = (edits: readonly LineEdit[], name: string): string => {
    fitSessions.current ??= new LayerSessions(defaultRegistry);
    const { text: tried, touched } = applyEdits(textOf(layer), edits);
    const layers = layer.kind === 'sheet' ? doc.layers : doc.layers.map((l) => (l.id === layer.id ? { ...l, text: tried } : l));
    const evaluated = fitSessions.current.evaluate(layer.kind === 'sheet' ? tried : doc.source, layers, tables, blocks);
    const own = (layer.kind === 'calc' ? evaluated.aux.get(layer.id) : undefined) ?? evaluated.main;
    const printed = buildPrintDocument(own, { catalog: printCatalog, registry: defaultRegistry, digits: doc.layout.digits, title: '', resolveFile, ...(doc.layout.chartStyle ? { chartStyle: doc.layout.chartStyle } : {}) });
    const lines = tried.split('\n');
    const calls = new RegExp(`(^|[^\\p{L}\\p{N}_])${name}\\(`, 'u');
    return printed.blocks
      .filter((b) => 'line' in b && typeof b.line === 'number' && (touched.includes(b.line) || (b.kind === 'chart' && calls.test(lines[b.line - 1] ?? ''))))
      .map((b) => renderBlockHtml(b, ui, { defineOperator: '≔', ...(doc.layout.style ? { style: doc.layout.style } : {}) }))
      .join('\n');
  };
  /**
   * What Insert > Chart… can draw: the functions of one and of two variables, the named relations and the series
   * of the sheet. The ranges first offered are found by trying the function with the units of the values it uses
   * (x in metres where it takes a, b in metres), up to a value of that unit (0 m .. a).
   */
  const chartSources = (): ChartSources => {
    fitSessions.current ??= new LayerSessions(defaultRegistry);
    const sheetText = textOf(layer);
    const lines = sheetText.split('\n');
    const namesIn = (e: Expr, out: string[] = []): string[] => {
      if (e.kind === 'variable' && !out.includes(e.name)) out.push(e.name);
      for (const v of Object.values(e)) {
        if (v && typeof v === 'object') for (const c of Array.isArray(v) ? v : [v]) if (c && typeof c === 'object' && 'kind' in c && 'span' in c) namesIn(c as Expr, out);
      }
      return out;
    };
    const quantityOf = (name: string) => {
      const v = result.values.get(name);
      return v?.type === 'quantity' && !v.im ? v : undefined;
    };
    // Does f(1 u₁, 1 u₂) give a number? Tried in a line of its own after the sheet.
    const works = (name: string, units: readonly string[]) => {
      const probe = `${name}(${units.map((u) => (u ? `1 ${u}` : '1')).join(', ')})`;
      const own = fitSessions.current!.evaluate(layer.kind === 'sheet' ? `${sheetText}\n${probe}` : doc.source, layer.kind === 'sheet' ? doc.layers : doc.layers.map((l) => (l.id === layer.id ? { ...l, text: `${sheetText}\n${probe}` } : l)), tables, blocks);
      const res = (layer.kind === 'calc' ? own.aux.get(layer.id) : undefined) ?? own.main;
      const last = res.statements.find((r) => r.statement.span.line === lines.length + 1);
      return last?.status === 'ok' && last.value?.type === 'quantity' && Number.isFinite(last.value.si);
    };
    const functions: ChartFunction[] = [];
    for (const r of result.statements) {
      const s = r.statement;
      if (s.kind !== 'definition' || !s.params || (s.params.length !== 1 && s.params.length !== 2) || r.status === 'error') continue;
      const params = s.params.map((p) => p.name);
      const used = namesIn(s.expr).filter((n) => !params.includes(n) && quantityOf(n));
      const units = ['', ...new Set(used.map((n) => quantityOf(n)!.hint?.symbol ?? '').filter(Boolean))].slice(0, 5);
      const combos = params.length === 1 ? units.map((u) => [u]) : units.flatMap((u) => units.map((w) => [u, w]));
      const fitting = combos.find((c) => works(s.name, c)) ?? params.map(() => '');
      // Up to a value of the sheet of that unit (each parameter its own one), else 10 of the unit.
      const taken = new Set<string>();
      const ranges = fitting.map((u) => {
        const ref = used.find((n) => !taken.has(n) && quantityOf(n)!.si > 0 && (quantityOf(n)!.hint?.symbol ?? '') === u);
        if (ref) taken.add(ref);
        return { from: u ? `0 ${u}` : '0', to: ref ?? (u ? `10 ${u}` : '10') };
      });
      functions.push({ name: s.name, params, ranges });
    }
    const relations: ChartRelation[] = [];
    for (const r of result.statements) {
      const s = r.statement;
      if (s.kind !== 'derive' || !s.relation || typeof s.format?.eq !== 'string') continue;
      const text = (lines[s.span.line - 1] ?? '').replace(/^\s*relation\s+/, '').replace(/\s*\{[^}]*\}\s*$/, '').trim();
      const names = s.members.flatMap((m) => namesIn(m));
      const axes = [...new Set(names.filter((n) => !quantityOf(n)))].slice(0, 2);
      // As far round as the largest value it uses, and a half more: the curve stays inside.
      const scale = names.map(quantityOf).filter((q) => q && q.si > 0).sort((p, q) => q!.si - p!.si)[0];
      const ref = scale ? names.find((n) => quantityOf(n) === scale)! : undefined;
      const span = ref ? { from: `-1.5·${ref}`, to: `1.5·${ref}` } : { from: '-10', to: '10' };
      relations.push({ name: s.format.eq, text, axes, ranges: axes.map(() => span) });
    }
    return { functions, relations, series: fitSeries(result).map((f) => f.expr) };
  };
  /** The chart of a line as it will print, inserted after the line being edited (or at the end). */
  const previewChart = (line: string): string => {
    const after = currentRange()?.end ?? lineCount;
    return previewFit([{ start: after + 1, removed: 0, lines: [line] }], '\u0000');
  };
  const applyFit = (edits: readonly LineEdit[]) => {
    const { text: changed, touched } = applyEdits(text, edits);
    setSource(changed);
    setEditing(undefined);
    if (touched[0] !== undefined) reveal.current = { layer: layer.id, line: touched[0] };
  };
  /** The curve of a chart (its line, its series) when it is fitted through points as the dialog writes it. */
  const fittedCurve = (line: number, series: number) => {
    const chart = result.statements.find((r) => r.statement.span.line === line && r.statement.kind === 'display' && r.statement.expr.kind === 'call' && r.statement.expr.name === 'plot')?.statement;
    const arg = chart?.kind === 'display' && chart.expr.kind === 'call' ? chart.expr.args[series] : undefined;
    if (arg?.kind !== 'call') return undefined;
    const own = result.statements.find((r) => r.statement.kind === 'definition' && r.statement.name === arg.name)?.statement;
    return own ? readFit(own, result.source, fitSeries(result)) : undefined;
  };
  /** A click on a curve of a chart: a curve fitted through points opens in the dialog to be changed. */
  const editCurve = (line: number, series: number) => {
    const found = fittedCurve(line, series);
    if (!found) return;
    setFitEdit(found);
    setDialog('fit');
  };

  /**
   * Ctrl+C on marked rows: their text, and (kept in the window) the pictures and tables they use,
   * so Ctrl+V in another calculation brings them along.
   */
  const copyRows = (rows: readonly { start: number; end: number; text: string }[]): string => {
    const text = [...rows].sort((a, b) => a.start - b.start).map((r) => r.text).join('\n');
    const files = new Map([...text.matchAll(/\]\(([^)\s]+)\)/g)].flatMap((m) => (doc.files.has(m[1]!) ? [[m[1]!, doc.files.get(m[1]!)!] as const] : [])));
    const tables = new Map([...doc.tables].filter(([name]) => new RegExp(`(^|[^\\p{L}\\p{N}_])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}\\p{N}_]|$)`, 'u').test(text)));
    rowClipboard = { text, files, tables };
    return text;
  };
  /**
   * Ctrl+V into a layer that holds no lines of calculation, by what the layer holds (a table or a script from a
   * model's answer, say): a data layer takes a table, the checks in Python a script, the sources text at their end.
   * `inWord`: pasted inside the text of a layer, where only a script of Python is taken apart from what the text
   * editor does. True when the paste was taken here.
   */
  /** The calculation for an AI in a chat: the printed sheet with its assignment, tables, messages and the language. */
  const forAi = (): string =>
    aiExportText({ title: aiTitle(), source: doc.source, result: evaluation.main, tables: [...evaluation.main.tables.values()], catalog: ui });
  /** The title of the calculation by its first heading (# Činka), else as the file is named. */
  const aiTitle = (): string => /^#\s+(.+)$/m.exec(doc.source)?.[1]?.replace(/\s*\{[^{}]*\}\s*$/, '').trim() || fileName(doc);

  const pasteIntoLayer = (text: string, inWord: boolean): boolean => {
    if (layer.kind === 'sheet' || layer.kind === 'calc') return false;
    const fence = '`'.repeat(3);
    if (layer.kind === 'python') {
      const blocks = [...text.matchAll(new RegExp(`${fence}[^\\n]*\\n([\\s\\S]*?)${fence}`, 'g'))].map((m) => m[1]!.replace(/\n+$/, ''));
      const looksLikeCode = /^\s*(import |from \S+ import |def |for |while |if |print\(|result\()|^\s*[\p{L}_][\p{L}\p{N}_]*\s*=\s*\S/mu.test(text);
      if (inWord && blocks.length === 0 && !looksLikeCode) return false;
      if (layer.locked) {
        setNotice(t(ui, 'layers.lockedNotice'));
        return true;
      }
      for (const code of blocks.length > 0 ? blocks : [text]) if (code.trim()) keepCheck(code);
      return true;
    }
    if (inWord) return false;
    if (layer.locked) {
      setNotice(t(ui, 'layers.lockedNotice'));
      return true;
    }
    if (layer.kind === 'data') {
      void pasteTable(doc, text, ui).then((made) => (made ? applyTable(made) : setNotice(t(ui, 'paste.noTable'))));
      return true;
    }
    if (layer.kind === 'sources') {
      const id = layer.id;
      changeWith((present) => {
        const before = (present.layers.find((l) => l.id === id)?.text ?? '').trimEnd();
        return { ...present, layers: updateLayer(present.layers, id, { text: before ? `${before}\n\n${text}\n` : `${text}\n` }) };
      });
      return true;
    }
    return false;
  };

  /**
   * Ctrl+V outside a line: the text of the clipboard as rows after the current one, with what copied rows use and
   * this calculation lacks. `inEmpty`: pasted into an empty line being edited, which the rows take the place of.
   */
  const pasteRows = (pasted: string, inEmpty = false) => {
    const text = pasted.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
    if (!text.trim()) return;
    if (pasteIntoLayer(text, false)) return;
    const into = layer.kind === 'sheet' || layer.kind === 'calc' ? layer : doc.layers[0]!;
    // The whole calculation again, as an AI in a chat returns it (its title the title of this sheet): replace it all,
    // or put it in as rows, as the user says.
    const firstOf = (lines: string) => lines.split('\n').find((l) => l.trim() !== '')?.trim() ?? '';
    const ownText = textOf(into);
    if (/^#\s/.test(firstOf(text)) && firstOf(text) === firstOf(ownText) && ownText.split('\n').filter((l) => l.trim() !== '').length > 1) {
      void askChoice(t(ui, 'paste.replaceAsk', { title: firstOf(text).replace(/^#\s+/, '') }), [t(ui, 'paste.replace'), t(ui, 'paste.insert')]).then((choice) => {
        if (choice === 0) {
          setLayerText(into, `${text}\n`, `${into.id}:paste`);
          setEditing(undefined);
          reveal.current = { layer: into.id, line: 1 };
        } else if (choice === 1) putRows(text, into, inEmpty);
      });
      return;
    }
    putRows(text, into, inEmpty);
  };

  /** Rows of the clipboard after the current one (in place of an empty line being edited). */
  const putRows = (text: string, into: Layer, inEmpty: boolean) => {
    const range = into.id === layer.id ? currentRange() : undefined;
    const replace = inEmpty && range ? range : undefined;
    const at = replace ? replace.start - 1 : (range?.end ?? lastRowInView(into.id) ?? textOf(into).split('\n').length);
    const carried = rowClipboard?.text === text ? rowClipboard : undefined;
    changeWith((present) => {
      const files = new Map(present.files);
      for (const [path, bytes] of carried?.files ?? []) if (!files.has(path)) files.set(path, bytes);
      let next: SheetDocument = { ...present, files };
      for (const [name, table] of carried?.tables ?? []) {
        if (next.tables.has(name)) continue;
        next = assignTable({ ...next, tables: new Map(next.tables).set(name, table) }, name);
      }
      const own = into.kind === 'sheet' ? next.source : (next.layers.find((l) => l.id === into.id)?.text ?? '');
      // A whole calculation with its own title (from a chat) pasted into a new sheet that holds only its title:
      // it takes the place of that title, not a second one under it.
      const ownLines = own.split('\n').filter((l) => l.trim() !== '');
      const titleOnly = ownLines.length === 1 && /^#\s/.test(ownLines[0]!);
      const titled = /^#\s/.test(text.split('\n').find((l) => l.trim() !== '') ?? '');
      const changed = titleOnly && titled ? `${text}\n` : replace ? replaceLines(own, replace.start, replace.end, text) : insertLineAfter(own, at, text);
      return into.kind === 'sheet' ? { ...next, source: changed } : { ...next, layers: updateLayer(next.layers, into.id, { text: changed }) };
    });
    setEditing(undefined);
    reveal.current = { layer: into.id, line: at + 1 };
  };

  /**
   * LaTeX pasted into a line of the calculation (from Wikipedia, a thesis, a model's answer), written in
   * its language: an empty line takes the formula as a definition (more of them as rows), inside a line
   * it is an expression. False for text that is no LaTeX: it is pasted as it is.
   */
  const pasteLatex = (area: HTMLTextAreaElement, pasted: string): boolean => {
    const lines = latexPaste(pasted);
    if (!lines) return false;
    const shown = (text: string) => (decimalComma ? toDecimalComma(text) : text);
    const empty = area.value.trim() === '';
    const part = empty ? lines[0] : lines.length === 1 ? (latexLine(pasted.replace(/^\s*\$+|\$+\s*$/g, '')) ?? lines[0]) : undefined;
    if (lines.length > 1 || part === undefined) {
      pasteRows(lines.join('\n'), empty);
      return true;
    }
    area.focus();
    area.setRangeText(shown(part), empty ? 0 : area.selectionStart, empty ? area.value.length : area.selectionEnd, 'end');
    area.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  };

  const insertSymbol = (symbol: string) => {
    const area = document.querySelector<HTMLTextAreaElement>('textarea.row-editor');
    // { } and {=}: braces around the marked words, or empty ones with the cursor inside.
    if (symbol === '{}' || symbol === '{=}') return insertBraces(symbol === '{}' ? '{' : '{=');
    // A line of text edited formatted: the symbol among its words.
    if (textFormat && symbol !== ':=') return textFormat.insert(symbol);
    if (area && symbol === ':=') {
      // The definition sign at the cursor, spaced; on an empty line a new name before it.
      const before = area.value.slice(0, area.selectionStart);
      const text = before.trim() === '' ? `${uniqueName('x')} := ` : `${/\s$/.test(before) ? '' : ' '}:= `;
      area.focus();
      area.setRangeText(text, area.selectionStart, area.selectionEnd, 'end');
      area.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (area) {
      area.focus();
      area.setRangeText(symbol, area.selectionStart, area.selectionEnd, 'end');
      area.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      insertLine(symbol);
    }
  };

  /** A quantity named in a text: only in a line being edited, there is nothing to brace elsewhere. */
  const insertBraces = (open: string) => {
    if (textFormat) {
      const marked = document.getSelection()?.toString() ?? '';
      textFormat.insert(`${open}${marked}}`);
      if (!marked) (document.getSelection() as unknown as { modify(alter: string, direction: string, unit: string): void }).modify('move', 'backward', 'character');
      return;
    }
    const area = document.querySelector<HTMLTextAreaElement>('textarea.row-editor');
    if (!area) return setNotice(t(ui, 'cmd.textNameWhere'));
    const [from, to] = [area.selectionStart, area.selectionEnd];
    area.focus();
    area.setRangeText(`${open}${area.value.slice(from, to)}}`, from, to, 'end');
    if (from === to) area.setSelectionRange(from + open.length, from + open.length);
    area.dispatchEvent(new Event('input', { bubbles: true }));
  };

  /** A function from the Functions toolbar: into the line being edited at the cursor, else as a new line. */
  const insertTemplate = (template: string, line = false) => {
    const { text: source, cursor } = templateParts(template);
    const area = document.querySelector<HTMLTextAreaElement>('textarea.row-editor');
    if (textFormat && !line) return textFormat.insert(source);
    if (area && !line) {
      // The line shows decimal-comma notation; commas become semicolons, lengths stay.
      const shown = decimalComma ? toDecimalComma(source) : source;
      const start = area.selectionStart;
      area.focus();
      area.setRangeText(shown, start, area.selectionEnd, 'end');
      area.dispatchEvent(new Event('input', { bubbles: true }));
      // The cursor inside the template, after the line is updated (the line's editor keeps it if it is made anew).
      area.setSelectionRange(start + cursor, start + cursor);
    } else {
      insertLine(source, cursor);
    }
  };

  const clipboard = (action: 'cut' | 'copy' | 'paste') => {
    // Edit > Paste puts a picture from the clipboard into the sheet too.
    if (action === 'paste' && desktop) {
      void desktop.clipboardPictures().then((pictures) => {
        if (pictures.length > 0) void insertPictures(pictures);
        else void navigator.clipboard.readText().then((text) => {
          const row = document.querySelector<HTMLTextAreaElement>('textarea.row-editor');
          if (row && pasteLatex(row, text)) return;
          if (row || textFormat) insertSymbol(text);
        });
      });
      return;
    }
    const area = document.querySelector<HTMLTextAreaElement>('textarea.row-editor') ?? document.querySelector<HTMLElement>('[data-text-editor]');
    if (!area) return;
    area.focus();
    if (action === 'paste') void navigator.clipboard.readText().then((text) => (area instanceof HTMLTextAreaElement && area.matches('.row-editor') && pasteLatex(area, text)) || insertSymbol(text));
    else document.execCommand(action);
  };

  // ------------------------------------------------------------------------
  // View
  // ------------------------------------------------------------------------

  const geometry = pageGeometry(doc.layout.paper, doc.layout.orientation);
  const pageWidthPx = geometry.width * MM_TO_PX;
  // A layer as the second page takes the place of the continuation: one page in each panel.
  const fitPages = zoomChoice.startsWith('fit') ? (openPanes.length > 1 ? 1 : Number(zoomChoice.slice(3))) : 0;
  // Panels side by side share the width; "fit" fits pages into one panel.
  const panelWidth = scrollWidth;
  // The chosen number of pages side by side is kept even in a narrow panel (down to 20 %).
  const zoom = fitPages > 0 ? Math.max(0.2, Math.min(2, (panelWidth - 48 - PAGE_GAP_PX * (fitPages - 1)) / (fitPages * pageWidthPx))) : Number(zoomChoice) || 1;

  const setZoom = (choice: string) => {
    setZoomChoice(choice);
    remember('kalketa.zoom', choice);
  };
  const zoomBy = (direction: 1 | -1) => {
    const next = direction > 0 ? ZOOM_STEPS.find((z) => z > zoom + 0.01) : [...ZOOM_STEPS].reverse().find((z) => z < zoom - 0.01);
    if (next) setZoom(String(next));
  };
  const choosePane = (next: Pane) => {
    setPane(next);
    remember('kalketa.pane', next);
  };
  const changeToolbars = (layout: ToolbarLayout) => {
    setToolbars(layout);
    remember(TOOLBARS_KEY, JSON.stringify(layout));
  };

  const startResize = (e: ReactMouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = paneWidth;
    let width = startWidth;
    const move = (m: MouseEvent) => {
      width = Math.max(260, Math.min(window.innerWidth - 400, startWidth + startX - m.clientX));
      setPaneWidth(width);
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      remember('kalketa.paneWidth', String(width));
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  const applyTable = (change_: TableChange | undefined) => {
    if (!change_) return;
    const next = assignTable(change_.doc, change_.name);
    change(next);
    // The table opens in its data layer next to the sheet.
    const home = next.layers.find((l) => l.kind === 'data' && l.tables?.includes(change_.name));
    if (home) openBeside(home.id);
    if (change_.messages.length > 0) setNotice(change_.messages.join(' '));
  };

  // ------------------------------------------------------------------------
  // Commands, menus, shortcuts
  // ------------------------------------------------------------------------

  const commands: Map<string, Command> = buildCommands({
    catalog: ui,
    desktop: !!desktop,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    zoomChoice,
    pane,
    tableEditor,
    aiOn,
    documents: docs.tabs.length,
    aiRecords: hasAiRecords(doc),
    greekCapitals,
    actions: {
      newDocument: () => openDocument(emptyDocument(t(ui, 'editor.untitled'), language), undefined, [], true),
      open: () => void pickAndOpen({ sheets: t(ui, 'editor.sheetFiles') }).then(show),
      save: () => void save(),
      saveAs: () => void save(true),
      // Always into a new file (never over the open one); the calculation itself keeps its conversations.
      saveCopyWithoutAi: () =>
        void copyWithoutAiRecords(doc)
          .then((copy) => saveDocument(copy, undefined, undefined, { openElsewhere: t(ui, 'docs.openElsewhere') }))
          .then((target) => target?.kind === 'path' && setNotice(t(ui, 'file.savedWithoutAi', { path: target.path }))),
      closeDocument: () => void closeDocument(tab.id),
      closeAllDocuments: () => void closeAllDocuments(),
      newWindow: () => void desktop?.newWindow(),
      cycleDocument: (direction) => switchDocument(cycleTab(docs, direction)),
      properties: () => setDialog('properties'),
      revisions: () => setDialog('revisions'),
      print: printout,
      exportPdf: () =>
        void confirmAiPrint().then((yes) => {
          // Named as the saved calculation (Ohrev.kalk → Ohrev.pdf), so the two are found together; by its title until saved.
          if (yes) void desktop?.exportPdf({ html: printoutHtml(), suggestedName: tab.path ? (tab.path.split(/[\\/]/).pop() ?? '').replace(/\.(kalk|cc)$/i, '') || fileName(doc) : fileName(doc) });
        }),
      aiExport: () => {
        const text = forAi();
        if (desktop) {
          void desktop.aiExport({ name: `${aiTitle()} – AI`, text, labels: { title: t(ui, 'aiExport.dragTitle'), hint: t(ui, 'aiExport.dragHint'), folder: t(ui, 'aiExport.folder') } });
          return;
        }
        // In the browser: the file is downloaded, to be dragged from the downloads into the chat.
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
        link.download = `${aiTitle()} – AI.md`;
        link.click();
        URL.revokeObjectURL(link.href);
      },
      copyForAi: () => void navigator.clipboard.writeText(forAi()).then(() => setNotice(t(ui, 'aiExport.copied'))),
      example: () => openDocument(exampleDocument(undefined, t(ui, 'samples.prefix'), language), undefined),
      start: () => setStartOpen(true),
      exit: () => window.close(),
      undo: () => {
        setEditing(undefined);
        setHistory(undo);
      },
      redo: () => {
        setEditing(undefined);
        setHistory(redo);
      },
      clipboard,
      duplicateLine: () => {
        const range = currentRange();
        if (!range) return;
        const lines = text.split('\n').slice(range.start - 1, range.end).join('\n');
        setSource(insertLineAfter(text, range.end, lines));
      },
      selectAll: () => {
        setEditing(undefined);
        setSelectAll((n) => n + 1);
      },
      deleteLine: () => {
        const range = currentRange();
        if (!range) return;
        setSource(deleteLines(text, range.start, range.end));
        setEditing(undefined);
        setSelected(undefined);
      },
      setZoom,
    onePage,
      zoomBy,
      setPane: choosePane,
      toggleTableEditor: () => setTableEditor((v) => !v),
      customize: () => setDialog('customize'),
      insert,
      newTable: () => void createTable(doc, ui).then(applyTable),
      importTable: () => void importTableFile(doc, ui).then(applyTable),
      addLayer: (kind) => void newLayer(kind),
      insertBlock: () => void insertBlock(),
      settings: () => setDialog('settings'),
      mcp: () => setDialog('mcp'),
      mcpHelp: () => setDialog('mcpHelp'),
      intent: () => startIntent(),
      study: () => {
        void libraries.refresh();
        setDialog('study');
      },
      toggleAi: () => {
        if (aiOn) rememberConversation(chat);
        setAiOn(!aiOn);
      },
      shortcuts: () => setDialog('shortcuts'),
      // F1 opens the help on the function the cursor is in (or the first one of the selected line).
      functions: () => {
        const area = document.querySelector<HTMLTextAreaElement>('textarea.row-editor');
        const line = selectedLine();
        setHelpFunction((area ? helpNamesOfLine(area.value, area.selectionStart) : helpNamesOfLine(line))[0]);
        setDialog('functions');
      },
      insertFunction: () => setDialog('insertFunction'),
      insertFormula: () => {
        setFormulaShown(undefined);
        setDialog('insertFormula');
      },
      fitCurve: () => {
        setFitEdit(undefined);
        setDialog('fit');
      },
      insertChart: () => setDialog('chart'),
      about: () => setDialog('about'),
      insertSymbol,
      toggleGreekCapitals: () =>
        setGreekCapitals((on) => {
          remember(GREEK_CAPITALS_KEY, on ? 'no' : 'yes');
          return !on;
        }),
      insertTemplate,
      find: openFind,
      findNext: () => stepFind(1),
      insertMatrix: () => setDialog('matrix'),
      insertPicture: () => void insertPictureFile(),
      insertCanvas,
      importSmathFile,
      insertSketch,
    },
  });

  // Pictures come by dropping files on the sheet or by pasting (Ctrl+V): a
  // screenshot, a picture copied in another program, or a picture file copied
  // in Explorer or a Linux file manager.
  const dialogOpen = useRef(false);
  dialogOpen.current = dialog !== undefined || canvasPath !== undefined;
  const picturesRef = useRef(insertPictures);
  picturesRef.current = insertPictures;
  const pasteRowsRef = useRef(pasteRows);
  pasteRowsRef.current = pasteRows;
  const pasteIntoLayerRef = useRef(pasteIntoLayer);
  pasteIntoLayerRef.current = pasteIntoLayer;
  const pasteLatexRef = useRef(pasteLatex);
  pasteLatexRef.current = pasteLatex;
  const layerOfElement = (element: EventTarget | null): Layer | undefined => {
    const id = (element as Element | null)?.closest?.('.layer-view')?.getAttribute('data-layer');
    return id ? doc.layers.find((l) => l.id === id) : undefined;
  };
  const layerOfRef = useRef(layerOfElement);
  layerOfRef.current = layerOfElement;
  // A calculation dropped on the window opens in a tab of its own, as File > Open does (from its place on the disk).
  const openDroppedRef = useRef((path: string) => void desktop?.openPath(path).then((file) => (file ? openBytes(file.name, file.bytes, { kind: 'path', path: file.path }).then(show) : undefined)));
  openDroppedRef.current = (path: string) => void desktop?.openPath(path).then((file) => (file ? openBytes(file.name, file.bytes, { kind: 'path', path: file.path }).then(show) : undefined));
  useEffect(() => {
    const hasFiles = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes('Files');
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      // Without this the window would open the dropped file instead of the sheet.
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const drop = (e: DragEvent) => {
      // The word-processor editor of the sources places pictures itself.
      if (!hasFiles(e) || (e.target as HTMLElement | null)?.closest?.('.notes-word')) return;
      e.preventDefault();
      const all = [...(e.dataTransfer?.files ?? [])];
      // Calculations open (each in its tab); pictures go into the sheet where they were dropped.
      const sheets = all.filter((f) => /\.(kalk|cc|calc)$/i.test(f.name));
      for (const f of sheets) {
        const path = desktop?.pathOfFile?.(f) ?? '';
        if (path) openDroppedRef.current(path);
      }
      const files = all.filter((f) => !sheets.includes(f));
      if (files.length === 0) return;
      const target = layerOfRef.current(e.target);
      const line = target ? lineAtRef.current(target.id, e.clientX, e.clientY) : undefined;
      void Promise.all(files.map(fromFile)).then((pictures) => {
        const found = pictures.filter((p): p is IncomingPicture => p !== undefined);
        void picturesRef.current(found, target, line);
      });
    };
    // A script of Python pasted into the text of the checks (not into a block of code there): a script of its own.
    // Caught before the text editor gets it: on the way up it had already put the script in as text, with its
    // # and ** escaped, above the kept script (Cinka3.kalk, 2026-11-09).
    const pasteScript = (e: ClipboardEvent) => {
      if (dialogOpen.current) return;
      const target = e.target as HTMLElement | null;
      if (!target?.closest?.('.notes-word') || target.closest('pre')) return;
      if (pasteIntoLayerRef.current((e.clipboardData?.getData('text/plain') ?? '').replace(/\r\n?/g, '\n'), true)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const paste = (e: ClipboardEvent) => {
      if (dialogOpen.current) return;
      if ((e.target as HTMLElement | null)?.closest?.('.notes-word')) return;
      const data = e.clipboardData;
      // Rows pasted into an empty line being edited (a new calculation opens with one): they become rows, not one line.
      const row = (e.target as HTMLElement | null)?.closest?.('textarea.row-editor');
      const rows = data?.getData('text/plain') ?? '';
      if (row instanceof HTMLTextAreaElement && ![...(data?.files ?? [])].length && pasteLatexRef.current(row, rows)) {
        e.preventDefault();
        return;
      }
      if (row instanceof HTMLTextAreaElement && row.value.trim() === '' && rows.replace(/\r?\n+$/, '').includes('\n') && ![...(data?.files ?? [])].length) {
        e.preventDefault();
        pasteRowsRef.current(rows, true);
        return;
      }
      const files = [...(data?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      if (files.length > 0) {
        e.preventDefault();
        // A copied picture (a screenshot) comes as "image.png": it has no name of its own.
        const named = (p: IncomingPicture | undefined) => (p && /^image\.\w+$/.test(p.name) ? { ...p, name: '' } : p);
        void Promise.all(files.map(fromFile)).then((pictures) => void picturesRef.current(pictures.map(named).filter((p): p is IncomingPicture => p !== undefined)));
        return;
      }
      // A file copied in a file manager arrives as its path (or nothing); the desktop reads it.
      const text = data?.getData('text/plain') ?? '';
      const looksLikeFile = /^(file:\/\/|\/|[A-Za-z]:\\).*\.(png|jpe?g|gif|webp|svg|bmp)\s*$/i.test(text.trim());
      // Text pasted outside any field (the menu took Ctrl+V, as on Linux; or the web): rows of the calculation.
      const inField = (e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]');
      if (!inField && text.trim() !== '' && !looksLikeFile) {
        e.preventDefault();
        pasteRowsRef.current(text);
        return;
      }
      if (!desktop || (text !== '' && !looksLikeFile)) return;
      e.preventDefault();
      const area = document.activeElement;
      void desktop.clipboardPictures().then((pictures) => {
        if (pictures.length > 0) void picturesRef.current(pictures);
        else if (text && area instanceof HTMLTextAreaElement) {
          area.setRangeText(text, area.selectionStart, area.selectionEnd, 'end');
          area.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    window.addEventListener('paste', paste);
    window.addEventListener('paste', pasteScript, true);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
      window.removeEventListener('paste', paste);
      window.removeEventListener('paste', pasteScript, true);
    };
  }, []);

  const commandsRef = useRef(commands);
  commandsRef.current = commands;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Function keys work alone (F1 help); other shortcuts need Ctrl.
      if (dialogOpen.current || !(e.ctrlKey || e.metaKey || /^F\d+$/.test(e.key))) return;
      const key = shortcutOf(e);
      const target = e.target as HTMLElement;
      const inRow = target.matches?.('textarea.row-editor');
      // The word-processor editor of the sources is an editable element, not a textarea: its own
      // clipboard, undo and editing keys (Ctrl+Enter, Ctrl+D…) stay with it.
      const inRich = !!target.closest?.('[contenteditable="true"]');
      // A line of text of the sheet edited formatted is still a row: deleting or doubling it works there too.
      const inSheetText = !!target.closest?.('[data-text-editor]');
      if (inRich && !(inSheetText && ['Ctrl+Shift+K', 'Ctrl+D', 'Ctrl+F', 'Ctrl+H', 'F3'].includes(key)) && !['Ctrl+N', 'Ctrl+O', 'Ctrl+S', 'Ctrl+Shift+S', 'Ctrl+P', 'Ctrl+W', 'Ctrl+Shift+N', 'Ctrl+Tab', 'Ctrl+Shift+Tab', 'Ctrl++', 'Ctrl+=', 'Ctrl+-', 'Ctrl+0', 'F1'].includes(key)) return;
      const inField = !inRow && target.matches?.('input, select, textarea');
      // Outside text fields Ctrl+V takes pictures from the clipboard directly (no paste event there to rely on),
      // else its text as rows (rows copied by Ctrl+C, here or in another calculation).
      if (key === 'Ctrl+V' && !inRow && !inField && desktop) {
        e.preventDefault();
        // Pictures that cannot be read (a clipboard of the system that holds none) do not stop the text.
        void desktop
          .clipboardPictures()
          .catch(() => [])
          .then(async (pictures) => {
            if (pictures.length > 0) return void picturesRef.current(pictures);
            const text = await desktop!.clipboardText().catch(() => '');
            if (text.trim()) pasteRowsRef.current(text);
          });
        return;
      }
      // Clipboard keys stay native; in other fields undo/redo stay native too.
      if (['Ctrl+X', 'Ctrl+C', 'Ctrl+V'].includes(key)) return;
      // In a line or a field Ctrl+A selects its text; elsewhere it marks the rows of the sheet, not the whole window.
      if (key === 'Ctrl+A' && (inRow || inField)) return;
      if (inField && ['Ctrl+Z', 'Ctrl+Y'].includes(key)) return;
      const aliases: Readonly<Record<string, string>> = { 'Ctrl+Shift+Z': 'Ctrl+Y', 'Ctrl+=': 'Ctrl++' };
      const wanted = aliases[key] ?? key;
      const command = [...commandsRef.current.values()].find((c) => c.shortcut === wanted);
      if (command?.enabled) {
        e.preventDefault();
        command.run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog]);

  const cmd = (id: string): MenuItem => ({ kind: 'command', id });
  const sep: MenuItem = { kind: 'separator' };
  const menus: Menu[] = [
    {
      label: t(ui, 'menu.file'),
      items: [
        cmd('file.new'),
        cmd('file.open'),
        cmd('file.start'),
        // Files of other programs apart from Open: what comes from them is a draft, with its report.
        { kind: 'submenu', label: t(ui, 'menu.import'), items: [cmd('file.importSmath')] },
        {
          kind: 'submenu',
          label: t(ui, 'menu.recent'),
          items: recent.length
            ? recent.map((path, i) => ({
                kind: 'action' as const,
                label: `&${i + 1} ${path}`,
                run: () => void desktop?.openPath(path).then((file) => (file ? openBytes(file.name, file.bytes, { kind: 'path', path: file.path }).then(show) : undefined)),
              }))
            : [{ kind: 'action' as const, label: t(ui, 'menu.noRecent'), enabled: false, run: () => undefined }],
        },
        sep,
        cmd('file.save'),
        cmd('file.saveAs'),
        cmd('file.saveWithoutAi'),
        cmd('file.close'),
        sep,
        cmd('file.properties'),
        cmd('file.revisions'),
        sep,
        cmd('file.print'),
        ...(desktop ? [cmd('file.pdf')] : []),
        cmd('file.aiExport'),
        sep,
        {
          // Sample calculations shipped with the program, each opened as a new unsaved document.
          kind: 'submenu',
          label: t(ui, 'menu.samples'),
          // By field, only the fields that have samples yet.
          items: SAMPLE_FIELDS.flatMap((field) => {
            const own = samples(language).filter((sample) => sample.field === field);
            const open = (list: readonly Sample[]): MenuItem[] =>
              list.map((sample, i) => ({
                kind: 'action' as const,
                label: `&${i + 1} ${sample.title}`,
                run: () => openDocument(exampleDocument(sample.id, t(ui, 'samples.prefix'), language), undefined),
              }));
            // A field split into parts: a submenu for each part that has samples.
            const parts = [...new Map(own.flatMap((s) => (s.subfield ? [[s.subfield.folder, s.subfield] as const] : []))).values()];
            const items: MenuItem[] = [
              ...open(own.filter((s) => !s.subfield)),
              ...parts.map((part) => ({ kind: 'submenu' as const, label: subfieldName(part, ui.locale), items: open(own.filter((s) => s.subfield?.folder === part.folder)) })),
            ];
            return own.length === 0 ? [] : [{ kind: 'submenu' as const, label: t(ui, `samples.field.${field}`), items }];
          }),
        },
        ...(desktop ? [sep, cmd('file.exit')] : []),
      ],
    },
    {
      label: t(ui, 'menu.edit'),
      items: [cmd('edit.undo'), cmd('edit.redo'), sep, cmd('edit.cut'), cmd('edit.copy'), cmd('edit.paste'), cmd('edit.copyForAi'), sep, cmd('edit.duplicateLine'), cmd('edit.deleteLine'), sep, cmd('edit.find'), cmd('edit.replace'), cmd('edit.findNext'), sep, cmd('edit.selectAll')],
    },
    {
      label: t(ui, 'menu.view'),
      items: [
        cmd('view.fit1'),
        cmd('view.fit2'),
        {
          kind: 'submenu',
          label: t(ui, 'menu.secondPage'),
          items: [
            { kind: 'action' as const, label: t(ui, 'view.secondContinues'), checked: openPanes.length === 1 && zoomChoice === 'fit2', run: () => chooseSecondPage(undefined) },
            ...doc.layers
              .filter((l) => l.id !== openPanes[0])
              .map((l) => ({
                kind: 'action' as const,
                label: `${LAYER_GLYPH[l.kind]} ${nameOf(l)}`,
                checked: openPanes[1] === l.id,
                run: () => chooseSecondPage(l.id),
              })),
          ],
        },
        sep,
        cmd('view.zoomIn'),
        cmd('view.zoomOut'),
        cmd('view.zoom100'),
        sep,
        { kind: 'submenu', label: t(ui, 'menu.pane'), items: [cmd('view.paneDetails'), cmd('view.paneNav'), cmd('view.paneTables'), cmd('view.paneLayers'), cmd('view.paneChat'), cmd('view.paneNone')] },
        cmd('view.tableEditor'),
        sep,
        {
          kind: 'submenu',
          label: t(ui, 'menu.toolbars'),
          items: toolbars.toolbars.map((tb) => ({
            kind: 'action' as const,
            label: toolbarName(tb, ui),
            checked: tb.visible,
            run: () => changeToolbars(setVisible(toolbars, tb.id, !tb.visible)),
          })),
        },
        cmd('view.customize'),
      ],
    },
    {
      label: t(ui, 'menu.insert'),
      items: [cmd('insert.text'), cmd('insert.definition'), cmd('insert.check'), cmd('insert.pick'), cmd('insert.pageBreak'), cmd('insert.clear'), sep, cmd('insert.picture'), cmd('insert.canvas'), cmd('insert.beamScheme'), cmd('insert.sectionScheme'), cmd('insert.function'), cmd('insert.formula'), cmd('insert.chart'), cmd('insert.fit'), cmd('insert.sheetTable'), cmd('insert.newTable'), cmd('insert.importTable'), cmd('insert.block'),
        ...(doc.blocks.size > 0
          ? [
              {
                kind: 'submenu' as const,
                label: t(ui, 'blocks.title'),
                items: [...doc.blocks].map(([name, b]) => ({
                  kind: 'action' as const,
                  label: `${t(ui, 'blocks.delete')} „${name}“ (${t(ui, 'blocks.version', { version: b.version })}${b.origin ? `, ${t(ui, 'blocks.origin', { origin: b.origin })}` : ''})`,
                  run: () => void deleteBlock(name),
                })),
              },
            ]
          : []),
        sep,
        { kind: 'submenu', label: t(ui, 'menu.layer'), items: [cmd('insert.layerCalc'), cmd('insert.layerData'), cmd('insert.layerSources'), cmd('insert.layerPython')] },
      ],
    },
    {
      // The look of the line of text being edited, as in a word processor.
      label: t(ui, 'menu.format'),
      items: (() => {
        const f = textFormat;
        const on = f !== undefined;
        const mark = (key: string, value: string | undefined, label: string, shortcut?: string): MenuItem => ({
          kind: 'action',
          label,
          enabled: on,
          checked: f ? (value === undefined ? !f.attributes.has(key) : f.attributes.get(key) === value) : false,
          run: () => f?.set(key, value),
          ...(shortcut ? { shortcut } : {}),
        });
        const choices = (key: string, values: readonly string[], label: (v: string) => string): MenuItem[] => [mark(key, undefined, t(ui, 'textStyle.defaultValue')), ...values.map((v) => mark(key, v, label(v)))];
        return [
          { kind: 'action', label: t(ui, 'textStyle.bold'), enabled: on, checked: !!f?.bold, shortcut: 'Ctrl+B', run: () => f?.toggleBold() },
          { kind: 'action', label: t(ui, 'textStyle.italic'), enabled: on, checked: !!f?.italic, shortcut: 'Ctrl+I', run: () => f?.toggleItalic() },
          sep,
          { kind: 'submenu', label: t(ui, 'textStyle.font'), items: [...choices('font', TEXT_FONT_KINDS, (v) => t(ui, `textStyle.font.${v}` as UiKey)), sep, ...systemFonts.map((name) => mark('font', fontValue(name), name))] },
          { kind: 'submenu', label: t(ui, 'textStyle.size'), items: choices('size', TEXT_SIZES, (v) => `${v} pt`) },
          {
            // The colour of the marked words, as a word processor gives it (of the whole line when none are marked).
            kind: 'submenu',
            label: t(ui, 'textStyle.color'),
            items: [
              ...[undefined, ...TEXT_COLORS].map((c): MenuItem => ({ kind: 'action', label: c ? t(ui, `textStyle.color.${c}` as UiKey) : t(ui, 'textProps.colorAuto'), enabled: on, checked: f?.color === c, run: () => f?.setColor(c) })),
              sep,
              { kind: 'action', label: t(ui, 'textProps.colorMore'), enabled: on, run: morePaletteColors },
            ],
          },
          sep,
          {
            kind: 'submenu',
            label: t(ui, 'textProps.style'),
            items: [0, 1, 2, 3].map((level): MenuItem => ({ kind: 'action', label: t(ui, `textProps.level${level}` as UiKey), enabled: on, checked: f?.level === level, shortcut: `Ctrl+Alt+${level}`, run: () => f?.setLevel(level) })),
          },
          {
            kind: 'submenu',
            label: t(ui, 'textStyle.align'),
            items: [
              mark('align', undefined, t(ui, 'textStyle.align.left'), 'Ctrl+L'),
              mark('align', 'center', t(ui, 'textStyle.align.center'), 'Ctrl+E'),
              mark('align', 'right', t(ui, 'textStyle.align.right'), 'Ctrl+R'),
              mark('align', 'justify', t(ui, 'textStyle.align.justify'), 'Ctrl+J'),
            ],
          },
          sep,
          { kind: 'action', label: t(ui, 'textProps.raw'), enabled: on, run: () => f?.raw() },
          ...(on ? [] : [{ kind: 'action' as const, label: t(ui, 'textProps.hint'), enabled: false, run: () => undefined }]),
        ];
      })(),
    },
    { label: t(ui, 'menu.tools'), items: [cmd('tools.ai'), cmd('tools.mcp'), cmd('tools.intent'), cmd('tools.study'), cmd('tools.settings')] },
    {
      label: t(ui, 'menu.window'),
      items: [
        ...(desktop ? [cmd('window.new'), sep] : []),
        cmd('window.next'),
        cmd('window.previous'),
        sep,
        cmd('window.closeAll'),
        sep,
        ...docs.tabs.map((d, i) => ({
          kind: 'action' as const,
          label: `&${i + 1} ${docLabel(d)}${isDirty(d) ? ' •' : ''}`,
          checked: d.id === tab.id,
          run: () => switchDocument(d.id),
        })),
      ],
    },
    { label: t(ui, 'menu.help'), items: [cmd('help.functions'), cmd('help.shortcuts'), cmd('help.mcp'), sep, cmd('help.about')] },
  ];

  const layerContent = (l: Layer, active: boolean) => {
    if (l.kind === 'data') {
      return (
        <TablesView
          key={l.id}
          doc={doc}
          catalog={ui}
          diagnostics={tableDiagnostics}
          resolveFile={resolveFile}
          names={layerTables.get(l.id) ?? []}
          assign={assignTable}
          onChange={(next) => (l.locked ? setNotice(t(ui, 'layers.lockedNotice')) : change(next))}
        />
      );
    }
    if (l.kind === 'ai' || l.kind === 'sources' || l.kind === 'python') {
      return (
        <PythonRunnerContext.Provider key={l.id} value={pythonRunner}>
        <NotesView
          key={l.id}
          layer={l}
          title={nameOf(l)}
          catalog={ui}
          readOnly={l.locked}
          resolveFile={resolveFile}
          fileExists={(path) => doc.files.has(path)}
          {...(l.kind === 'ai'
            ? {
                sources: aiSources(
                  conversations,
                  theorySections(doc.layers),
                  linkedLibraries(doc).map((link) => ({ ...link, source: sourceText(link.source) })),
                  new Map(libraries.found.flatMap((f) => librarySections(f.library).flatMap((s) => (s.id ? [[s.id, s.title] as const] : [])))),
                ),
                memory: aiMemoryOf(doc),
                changes: proposalViews(entriesOf(doc)),
                onDecide: decideProposal,
                onReview: reviewProposal,
                onForgetMemory: () =>
                  void askConfirm(t(ui, 'ai.memoryForgetConfirm')).then((yes) => {
                    if (yes) change(withAiMemory(doc, ''));
                  }),
                conversations,
                onContinueConversation: (id: string) => {
                  startedChat.current[tab.id] = id;
                  setActiveChat((all) => ({ ...all, [tab.id]: id }));
                  choosePane('chat');
                },
                onDeleteConversation: (id: string) =>
                  void askConfirm(t(ui, 'conv.deleteConfirm')).then((yes) => {
                    if (!yes) return;
                    change(withoutConversation(doc, id));
                    if (activeChat[tab.id] === id || chat?.id === id) setActiveChat((all) => ({ ...all, [tab.id]: '' }));
                  }),
              }
            : {})}
          {...(desktop && l.kind === 'sources' ? { onSaveLibrary: () => setLibraryLayer(l.id) } : {})}
          {...(desktop && l.kind === 'sources' && libraries.found.some((f) => f.study?.content.kind === 'pdf') ? { pickPdfCrop } : {})}
          {...(desktop && l.kind === 'sources' ? { readFormula, describeFigure, rereadText: () => void rereadSources(l.id), onStopReread: () => (stopReread.current = true), ...(rereading ? { rereading } : {}) } : {})}
          onChange={(next, files) => setLayerText(l, next, `${l.id}:notes`, files)}
          onSettle={() => {
            // New headings get their theory ids once the user stops typing in them.
            const layers = withTheoryIds(doc.layers);
            if (layers.some((x, i) => x !== doc.layers[i])) change({ ...doc, layers }, `${l.id}:notes`);
          }}
        />
        </PythonRunnerContext.Provider>
      );
    }
    const source = textOf(l);
    return (
      <main
        className="sheet-scroll"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('pages')) setEditing(undefined);
        }}
        onWheel={(e) => {
          if (!e.ctrlKey) return;
          e.preventDefault();
          zoomBy(e.deltaY < 0 ? 1 : -1);
        }}
      >
        {active && find && findable && (
          <div className="find-anchor">
            <FindBar catalog={ui} find={find} count={matches.length} onChange={changeFind} onStep={stepFind} onReplace={() => replaceFound(false)} onReplaceAll={() => replaceFound(true)} onClose={() => setFind(undefined)} />
          </div>
        )}
        <SheetView
          key={l.id}
          {...(active && found ? { found } : {})}
          source={source}
          result={resultOf(l)}
          print={prints.get(l.id)!}
          printCatalog={printCatalog}
          {...(footer && l.kind === 'sheet' ? { footer } : {})}
          editing={active ? editing : undefined}
          {...(controls.insertMenu ? { insertMenu } : {})}
          formulaMenu={formulaMenu}
          rowToolbar={controls.rowToolbar}
          autoDefine={controls.autoDefine}
          autocorrect={controls.autocorrect}
          autocomplete={controls.autocomplete}
          selected={active ? selected : undefined}
          {...(active ? { selectAll } : {})}
          resolveFile={resolveFile}
          onEdit={(range) => (l.locked && range ? setNotice(t(ui, 'layers.lockedNotice')) : setEditing(range))}
          onSelect={setSelected}
          onReplace={(start, end, lines) => replaceIn(l, start, end, lines)}
          onReplaceRows={(rows) => setLayerText(l, [...rows].sort((a, b) => b.start - a.start).reduce((text, r) => replaceLines(text, r.start, r.end, r.text), textOf(l)))}
          onInsertAfter={(line) => {
            setLayerText(l, insertLineAfter(source, line));
            setEditing({ start: line + 1, end: line + 1 });
          }}
          onTextFormat={setTextFormat}
          onMoreColors={morePaletteColors}
          onInsertBeside={(line) => {
            // A new cell: a line marked to stand beside the one above it, the cursor before its mark.
            setLayerText(l, replaceLines(insertLineAfter(source, line), line + 1, line + 1, '{beside}'));
            setEditing({ start: line + 1, end: line + 1, cursor: 0 });
          }}
          onDelete={(start, end) => setLayerText(l, deleteLines(source, start, end))}
          onDeleteRows={(rows) => setLayerText(l, deleteLineRanges(source, rows))}
          onPick={(statement, key, column) => pickIn(l, statement, key, column)}
          onReplacePicture={(start, end) => void replacePictureFile(l, start, end)}
          onEditCanvas={(path) => openCanvas(path)}
          onCopyRows={copyRows}
          onCurve={editCurve}
          onChartLook={(chart, write) => setChartLook({ chart, write })}
          {...(desktop ? { describePicture: describeFigure } : {})}
          onNotice={setNotice}
          curveEditable={(line, series) => !!fittedCurve(line, series)}
          onCanvasArea={(path, factorWidth, factorHeight, line) => {
            // The canvas's own size grows with its frame; what is drawn keeps its size and place.
            const scene = readScene(doc.files.get(path));
            const next = { ...scene, width: Math.max(20, Math.round(scene.width * factorWidth)), height: Math.max(10, Math.round(scene.height * factorHeight)) };
            const files = new Map([[path, writeScene(next)]]);
            if (line) setLayerText(l, replaceLines(textOf(l), line.start, line.end, line.text), undefined, files);
            else change({ ...doc, files: new Map([...doc.files, ...files]) });
          }}
          onEditCanvasWindow={(path) => openCanvas(path, 'window')}
          {...(canvasEdit?.mode === 'inline' ? { inlineCanvas: { path: canvasEdit.path, render: () => canvasEditor(canvasEdit.path, 'inline') } } : {})}
          onPlace={(start, end, after, line) => {
            // The new line and the move in one step: undone at once.
            setLayerText(l, moveLines(replaceLines(source, start, end, line), start, start + line.split('\n').length - 1, after));
            setSelected(undefined);
          }}
          onMoveLines={(start, end, after) => {
            setLayerText(l, moveLines(source, start, end, after));
            // The selection is kept by statement order, which the move changes.
            setSelected(undefined);
          }}
          geometry={geometry}
          zoom={zoom}
          title={l.kind === 'calc' ? nameOf(l) : (/^[ \t]*#(?!#)[ \t]*(.+?)[ \t]*$/m.exec(doc.source)?.[1] ?? doc.manifest.title)}
          headRight={headRight}
          uiCatalog={ui}
          decimalComma={decimalComma}
          calcStyle={doc.layout.style ?? 'airy'}
          pageNumbers={doc.layout.pageNumbers ?? 'continuous'}
          onSummary={(summary) => change({ ...doc, layout: { ...doc.layout, summary } })}
          {...(l.kind === 'sheet' ? { aiMade: aiMarks(source), onAiReviewed: reviewProposal, onAiShow: showProposal } : {})}
        />
      </main>
    );
  };

  // The status bar counts all calculation layers: an error in an auxiliary layer matters too.
  const diagnostics = allDiagnostics(evaluation);
  mcpEnv.current = {
    tabs: docs.tabs.map((d) => ({ title: docLabel(d), saved: !isDirty(d), active: d.id === tab.id })),
    sheet: () => prepareBriefing({ language: ui.locale, sheet: chatContext().sheet }).state,
    trace: (name) => traceName(evaluation.main, name),
    theory: (query) => {
      const sections = chatContext().sheet.theory ?? [];
      if (sections.length === 0) return 'The sheet has no theory: no sources layer and no theory library.';
      const chosen = selectTheory(sections, query);
      return `${chosen.whole ? '' : `${chosen.sections.length} of ${chosen.total} sections match; the others by title:\n${sections.filter((x) => x.id && !chosen.sections.includes(x)).map((x) => `[${x.id}] ${x.title}`).join('\n')}\n\n`}${theoryText(chosen.sections)}`;
    },
    guide: () => `${languageGuide()}\n\n${writingRules(pickedDetail.current ?? doc.layout.detail)}`,
    catalog: () => catalogText(catalogItems(FORMULA_LIBRARY, samples(ui.locale), ui), 'tools'),
    formula: (id) => {
      const entry = FORMULA_LIBRARY.find((e) => e.id === id);
      return entry && formulaText(entry, ui);
    },
    sample: (id) => {
      const found = samples(ui.locale).find((x) => x.id === id);
      const source = found && sampleSource(id, ui.locale);
      return found && source ? sampleText(id, found.title, source, ui) : undefined;
    },
    propose: (blocks, note, replaces, client) => {
      const answer = `${note ? `${note}\n\n` : ''}${blocks}`;
      const parsed = parseProposals(answer);
      if (parsed.length === 0) return { ok: false, text: 'No change could be read from the proposal.' };
      const conversationId = mcpConversationId(client);
      const conversation = conversationsOf(doc).find((c) => c.id === conversationId);
      const k = mcpTurn(conversationId, conversation?.turns.length ?? 0);
      const time = new Date().toISOString();
      const all = entriesOf(doc);
      // Corrections close what they correct (and what that corrected): a correction of an accepted one takes its lines out when accepted.
      const known = replaces.filter((id) => all.some((e) => e.id === id) || id.startsWith(`${conversationId}:`));
      const ids = parsed.map((_, n) => `${conversationId}:${k}:${n + 1}`);
      changeWith((present) => {
        const now = conversationsOf(present).find((c) => c.id === conversationId);
        const turns = [...(now?.turns ?? []), { role: 'assistant' as const, text: answer, time, model: client }];
        let next = withConversation(present, { id: conversationId, started: now?.started ?? time, provider: 'mcp', model: client, turns });
        // Read again from the sheet as it is now: a proposal made a moment ago may not be drawn yet.
        const allNow = entriesOf(present);
        const closing = [...new Set(replaces.filter((id) => allNow.some((e) => e.id === id)).flatMap((id) => [id, ...(allNow.find((e) => e.id === id)?.replaces ?? [])]))];
        const proposed = parsed.map((p, n): ChangeEntry => {
          const before = replacedLines(present.source, p);
          return { id: ids[n]!, kind: 'change', time, model: client, conversation: conversationId, from: p.from, to: p.to, ...(p.insert ? { insert: true } : {}), ...(before ? { before } : {}), after: p.lines, state: 'open', ...(closing.length > 0 ? { replaces: closing } : {}) };
        });
        const closed = entriesOf(present)
          .filter((e) => closing.includes(e.id) && e.state === 'open' && !e.replacedBy)
          .map((e) => ({ ...e, replacedBy: time }));
        next = withEntries(next, [...proposed, ...closed]);
        return next;
      }, 'ai-mcp');
      // Shown in the side pane at once, as an answer of the chat is, unless a conversation of the chat is open there.
      if (!chat || chat.provider === 'mcp' || pane !== 'chat') showMcpConversation(conversationId);
      // The sheet with the changes computed at once: what it breaks goes back to the AI, as in the chat.
      const check = checkProposedSheet(answer);
      const words = sheetCheckWords(ui, 'Correct the proposal: call propose_change again with all its changes corrected and these ids in "replaces".');
      const report = check && sheetNeedsAnswer(check) ? sheetReport(check, words) : 'Kalketa computed the sheet with the changes: no errors, no failed checks, no numbers in text it does not compute.';
      const unknown = replaces.filter((id) => !known.includes(id));
      // Other proposals still waiting: their lines are not in the sheet, so they must not be counted in.
      const waiting = all.filter((e) => e.conversation === conversationId && e.state === 'open' && !e.replacedBy && !replaces.includes(e.id)).map((e) => e.id);
      const others = waiting.length > 0 ? `\n\nStill waiting for the person, so NOT in the sheet: ${waiting.join(', ')}. Line numbers of a new proposal refer to the sheet without them; correct one with replaces, or withdraw tries with withdraw_proposals.` : '';
      return {
        ok: true,
        text: `Proposed as ${ids.join(', ')}: the person sees ${ids.length > 1 ? 'cards' : 'a card'} with Accept and Reject in Kalketa; nothing changes until then.${unknown.length > 0 ? ` Not found, so not replaced: ${unknown.join(', ')}.` : ''}${others}\n\n${report}`,
      };
    },
    status: (ids, client) => {
      const conversationId = mcpConversationId(client);
      const mine = entriesOf(doc).filter((e) => (ids.length > 0 ? ids.includes(e.id) : e.conversation === conversationId));
      if (mine.length === 0) return { ok: true, text: ids.length > 0 ? `No proposal ${ids.join(', ')} in this sheet.` : 'You have proposed nothing in this sheet yet.' };
      const views = proposalViews(mine);
      return {
        ok: true,
        text: views
          .map(({ entry: e, fits }) => {
            const state = e.replacedBy ? (e.state === 'accepted' ? 'accepted, then replaced by a correction (its lines taken out)' : 'replaced by a correction') : e.state === 'open' ? (fits === 'yes' ? 'open (waiting for the person)' : 'open, but the sheet changed since: it no longer fits; propose it again') : e.state === 'accepted' ? `accepted${e.reviewed ? ' and reviewed' : ''}` : 'rejected';
            return `${e.id}: ${state}${e.insert ? ` (after line ${e.from})` : ` (lines ${e.from}-${e.to})`}`;
          })
          .join('\n'),
      };
    },
    pythonCheck: async (code, note, client) => {
      const report = await runAnswerCheck(code, '');
      const words = pythonCheckWords(ui, 'When a result differs, find out which side is wrong before you propose anything: check the script against the theory step by step, do not move numbers until it fits.');
      const text = pythonReport([report], words, (n) => formatNumber(n, ui, { digits: 2 }));
      const conversationId = mcpConversationId(client);
      const time = new Date().toISOString();
      const fence = '`'.repeat(3);
      const agreed = report.ok && !report.declined && !report.postponed && report.rows.length > 0 && report.rows.every((row) => row.state === 'agree');
      // Kept in the conversation of the client: the side pane shows the script, its table, and Keep when it agreed.
      changeWith((present) => {
        const now = conversationsOf(present).find((c) => c.id === conversationId);
        const turns = [...(now?.turns ?? []), { role: 'assistant' as const, text: `${note ? `${note}\n\n` : ''}${fence}python\n${code}\n${fence}`, time, model: client }, { role: 'user' as const, text, time, check: true as const, agreed: [agreed] }];
        mcpTurn(conversationId, turns.length - 1);
        return withConversation(present, { id: conversationId, started: now?.started ?? time, provider: 'mcp', model: client, turns });
      }, 'ai-mcp');
      if (!chat || chat.provider === 'mcp' || pane !== 'chat') showMcpConversation(conversationId);
      return { ok: report.ok || !!report.declined || !!report.postponed, text: `${text}${agreed ? '\n\nThe person can keep this check in the layer Check in Python (a button under it in Kalketa).' : ''}` };
    },
    withdraw: (ids, client) => {
      const conversationId = mcpConversationId(client);
      const mine = entriesOf(doc).filter((e) => e.conversation === conversationId && e.state === 'open' && !e.replacedBy && (ids.length === 0 || ids.includes(e.id)));
      if (mine.length === 0) return { ok: true, text: 'Nothing to withdraw: you have no open proposal in this sheet.' };
      const decided = new Date().toISOString();
      changeWith((present) => withEntries(present, entriesOf(present).filter((e) => mine.some((m) => m.id === e.id) && e.state === 'open').map((e) => ({ ...e, state: 'rejected' as const, decided }))), 'ai-mcp');
      return { ok: true, text: `Withdrawn: ${mine.map((e) => e.id).join(', ')}.` };
    },
    proposeSheet: (title, lines, client) => {
      const conversationId = mcpConversationId(client);
      const conversation = conversationsOf(doc).find((c) => c.id === conversationId);
      const k = mcpTurn(conversationId, conversation?.turns.length ?? 0);
      const time = new Date().toISOString();
      const id = `${conversationId}:${k}:s1`;
      const fence = '`'.repeat(3);
      changeWith((present) => {
        const now = conversationsOf(present).find((c) => c.id === conversationId);
        const turns = [...(now?.turns ?? []), { role: 'assistant' as const, text: `${fence}sheet ${title}\n${lines.join('\n')}\n${fence}`, time, model: client }];
        const next = withConversation(present, { id: conversationId, started: now?.started ?? time, provider: 'mcp', model: client, turns });
        return withEntries(next, [{ id, kind: 'sheet', time, model: client, conversation: conversationId, title, lines, state: 'open' } satisfies SheetEntry]);
      }, 'ai-mcp');
      return { ok: true, text: `Proposed as ${id}: the person opens it in Kalketa as a new sheet with a click.` };
    },
  };
  const checks = [evaluation.main, ...evaluation.aux.values()].flatMap((r) => r.checks);
  /** The conversation of an AI from outside in the side pane, with its proposals to accept there. */
  const showMcpConversation = (id: string) => {
    startedChat.current[tab.id] = id;
    setActiveChat((all) => ({ ...all, [tab.id]: id }));
    choosePane('chat');
  };
  // Proposals of an AI from outside (MCP) waiting for the person: a bar over the sheet leads to them.
  const mcpPending = (() => {
    const changes = entriesOf(doc).filter((e) => e.conversation?.startsWith('mcp-') && e.state === 'open' && !e.replacedBy);
    const sheets = newSheetsOf(doc).filter((e) => e.conversation?.startsWith('mcp-') && e.state === 'open');
    const client = [...changes, ...sheets].at(-1)?.model ?? 'AI';
    return { changes, sheets, client };
  })();
  const errors = diagnostics.filter((d) => d.severity === 'error').length + tableDiagnostics.filter((d) => d.severity === 'error').length;
  const warnings = diagnostics.filter((d) => d.severity === 'warning').length;
  const failedChecks = checks.filter((c) => !c.passed).length;

  return (
    <div className="app" data-theme={controls.theme}>
      {controls.layout === 'ribbon' ? (
        <Ribbon
          menus={menus}
          commands={commands}
          catalog={ui}
          collapsed={ribbonCollapsed}
          onCollapse={(collapsed) => {
            setRibbonCollapsed(collapsed);
            remember(RIBBON_COLLAPSED_KEY, collapsed ? 'yes' : 'no');
          }}
        />
      ) : (
        <MenuBar menus={menus} commands={commands} />
      )}
      <div className="app-body">
        <ToolbarFrame
          layout={toolbars}
          hideTop={controls.layout === 'ribbon'}
          commands={commands}
          catalog={ui}
          onLayout={changeToolbars}
          aside={
            !tableEditor && pane !== 'none' && (
              <>
                <div className="pane-divider" onMouseDown={startResize} role="separator" aria-orientation="vertical" />
                <div className="side-pane" style={{ width: paneWidth }}>
                  {/* What the pane can show, as tabs: one click to switch, and it is clear what is there. */}
                  <nav className="pane-tabs" role="tablist" aria-label={t(ui, 'editor.pane')}>
                    {PANE_TABS.map(([id, label]) => (
                      <button key={id} type="button" role="tab" aria-selected={pane === id} className={`pane-tab${pane === id ? ' active' : ''}`} data-pane={id} onClick={() => choosePane(id)}>
                        {t(ui, label).replace('&', '')}
                      </button>
                    ))}
                    <span className="grow" />
                    <button type="button" className="pane-hide" title={t(ui, 'pane.hide')} onClick={() => choosePane('none')}>
                      ✕
                    </button>
                  </nav>
                  <div className="pane-body">
                    {textFormat && pane !== 'chat' && <TextProperties format={textFormat} catalog={ui} paletteRequest={paletteRequest} />}
                    {pane === 'chat' ? (
                      <ChatPane
                        catalog={ui}
                        intent={chat?.intent ?? intentFor === tab.id}
                        settings={aiSettings}
                        aiOn={aiOn}
                        onAiOn={(on) => {
                          if (!on) rememberConversation(chat);
                          setAiOn(on);
                        }}
                        turns={chat?.turns ?? []}
                        onTurns={(turns) => {
                          // Kept in the AI notes of the calculation: a new conversation gets its id with its first question.
                          const id = chat?.id ?? startedChat.current[tab.id] ?? globalThis.crypto.randomUUID();
                          startedChat.current[tab.id] = id;
                          const started = chat?.started ?? turns[0]?.time ?? new Date().toISOString();
                          setActiveChat((all) => ({ ...all, [tab.id]: id }));
                          const last = turns[turns.length - 1];
                          changeWith((present) => {
                            // The window of the conversation (its summary) stays as it was kept.
                            const kept = conversationsOf(present).find((c) => c.id === id)?.window;
                            let next = withConversation(present, { id, started, provider: aiSettings.provider, ...(aiSettings.model ? { model: aiSettings.model } : {}), ...(chat?.intent || intentFor === tab.id ? { intent: true } : {}), ...(kept ? { window: kept } : {}), turns });
                            if (last?.role !== 'assistant') return next;
                            // Changes the answer proposes go into the journal, open, with the lines they replace as they are now.
                            const known = new Set(entriesOf(next).map((e) => e.id));
                            const proposed = parseProposals(last.text)
                              .map((p, n): ChangeEntry => {
                                const before = replacedLines(next.source, p);
                                return {
                                  id: `${id}:${turns.length - 1}:${n + 1}`,
                                  kind: 'change',
                                  time: last.time ?? new Date().toISOString(),
                                  ...(last.model ? { model: last.model } : {}),
                                  conversation: id,
                                  from: p.from,
                                  to: p.to,
                                  ...(p.insert ? { insert: true } : {}),
                                  ...(before ? { before } : {}),
                                  after: p.lines,
                                  state: 'open',
                                };
                              })
                              .filter((e) => !known.has(e.id));
                            // An answer to the program's check of a proposal sends it again, corrected: it replaces
                            // that proposal (and what that one replaced), so nothing goes into the sheet twice.
                            const k = turns.length - 1;
                            const replaces = proposed.length > 0 && turns[k - 1]?.check === true && turns[k - 2]?.role === 'assistant' ? replacedIds(entriesOf(next), `${id}:${k - 2}:`) : [];
                            const closed = entriesOf(next)
                              .filter((e) => replaces.includes(e.id) && e.state === 'open' && !e.replacedBy)
                              .map((e) => ({ ...e, replacedBy: last.time ?? new Date().toISOString() }));
                            next = withEntries(next, [...(replaces.length > 0 ? proposed.map((e) => ({ ...e, replaces })) : proposed), ...closed]);
                          // Whole new calculations the answer wrote, to open as new sheets.
                          const knownSheets = new Set(newSheetsOf(next).map((e) => e.id));
                          const sheets = parseNewSheets(last.text)
                            .map((s, n): SheetEntry => ({
                              id: `${id}:${turns.length - 1}:s${n + 1}`,
                              kind: 'sheet',
                              time: last.time ?? new Date().toISOString(),
                              ...(last.model ? { model: last.model } : {}),
                              conversation: id,
                              title: s.title,
                              lines: s.lines,
                              state: 'open',
                            }))
                            .filter((e) => !knownSheets.has(e.id));
                          next = withEntries(next, sheets);
                            // The calculation keeps copies of the library sections an answer cited.
                            return libraries.recordCited(last.text, next);
                          }, 'ai-chat');
                        }}
                        proposals={(turn) => (chat ? proposalViews(entriesOf(doc).filter((e) => e.id.startsWith(`${chat.id}:${turn}:`))) : [])}
                        onDecide={decideProposal}
                        onMoveProposal={moveProposal}
                        {...(chat?.provider === 'mcp' ? { external: chat.model ?? 'MCP' } : {})}
                        lookup={(asked) =>
                          lookupAnswer(
                            asked,
                            {
                              formula: (id) => FORMULA_LIBRARY.find((e) => e.id === id),
                              sample: (id) => {
                                const s = samples(ui.locale).find((x) => x.id === id);
                                const source = s && sampleSource(id, ui.locale);
                                return s && source ? { title: s.title, source } : undefined;
                              },
                            },
                            ui,
                          )
                        }
                        {...(chat?.window ? { contextWindow: chat.window } : {})}
                        onWindow={(window) => {
                          const id = chat?.id ?? startedChat.current[tab.id];
                          if (!id) return;
                          changeWith((present) => {
                            const now = conversationsOf(present).find((c) => c.id === id);
                            return now ? withConversation(present, { ...now, window }) : present;
                          }, 'ai-chat');
                        }}
                        onReview={reviewProposal}
                      answerProposals={answerProposals}
                      onAcceptAll={acceptAll}
                      onNewSheet={toNewSheet}
                      newSheets={newSheetViews}
                      onOpenSheet={openNewSheet}
                      checkSheet={checkProposedSheet}
                      {...(desktop ? { runCheck: runAnswerCheck, onCheckToSources: keepCheck } : {})}
                      onChoice={keepChoice}
                      onKeepNote={keepNote}
                      noteKept={noteIsKept}
                        onNew={() => {
                          rememberConversation(chat);
                          if (intentFor === tab.id) setIntentFor(undefined);
                          startedChat.current[tab.id] = undefined;
                          setActiveChat((all) => ({ ...all, [tab.id]: '' }));
                        }}
                        libraries={libraries.entries}
                        onLibraries={() => void libraries.refresh()}
                        onToggleLibrary={libraries.toggle}
                        theory={[...theorySections(doc.layers), ...libraries.theory().sections]}
                        context={chatContext}
                        onOpenSettings={() => setDialog('settings')}
                      />
                    ) : pane === 'layers' ? (
                      <LayersPane
                        layers={doc.layers}
                        active={layer.id}
                        catalog={ui}
                        used={evaluation.used}
                        nameOf={nameOf}
                        open={openPanes}
                        onActivate={activate}
                        onOpenBeside={openBeside}
                        onChange={setLayers}
                        onAdd={(kind) => void newLayer(kind)}
                        onDelete={(id) => void deleteLayer(id)}
                        blocks={[...doc.blocks].map(([name, b]) => ({ name, version: b.version, ...(b.origin !== undefined ? { origin: b.origin } : {}) }))}
                        onDeleteBlock={(name) => void deleteBlock(name)}
                      />
                    ) : pane === 'nav' ? (
                      <NavigatorPane catalog={ui} {...navigation()} onJump={jumpToLine} />
                    ) : pane === 'details' ? (
                      <Inspector
                        result={result}
                        statement={selected}
                        line={selectedLine()}
                        // An option of a function changed in Details: written into the line being typed, else into the
                        // selected line of the sheet.
                        onLine={(next) => {
                          const area = document.querySelector<HTMLTextAreaElement>('textarea.row-editor');
                          if (area) {
                            area.setRangeText(next, 0, area.value.length, 'end');
                            area.dispatchEvent(new Event('input', { bubbles: true }));
                            return;
                          }
                          const at = selected !== undefined ? result.statements[selected]?.statement.span.line : undefined;
                          if (at !== undefined) setLayerText(layer, replaceLines(text, at, at, next), `${layer.id}:option:${at}`);
                        }}
                        catalog={ui}
                        decimalComma={decimalComma}
                        onLayer={activate}
                        onSelect={(statement) => {
                          setSelected(statement);
                          const line = result.statements[statement]?.statement.span.line;
                          document.querySelector(`.layer-view.active .row[data-line="${line}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
                        }}
                      />
                    ) : (
                      <TablesView doc={doc} catalog={ui} diagnostics={tableDiagnostics} resolveFile={resolveFile} onChange={(next) => change(next)} assign={assignTable} compact />
                    )}
                  </div>
                </div>
              </>
            )
          }
        >
          <DocumentTabs
            tabs={docs.tabs.map((d) => ({ id: d.id, title: docLabel(d), dirty: isDirty(d), ...(d.path !== undefined ? { path: d.path } : {}) }))}
            active={tab.id}
            catalog={ui}
            onSelect={switchDocument}
            onClose={(id) => void closeDocument(id)}
            onNew={() => commands.get('file.new')?.run()}
          />
          {notice && (
            <div className="notice" role="status" onClick={() => setNotice(undefined)}>
              {notice}
            </div>
          )}
          {mcpPending.changes.length + mcpPending.sheets.length > 0 && (
            <div className="notice mcp-pending" role="status">
              {t(ui, 'mcp.pending', { client: mcpPending.client, count: String(mcpPending.changes.length) })}
              {mcpPending.changes.length > 0 && (
                <button type="button" className="mcp-pending-show" onClick={() => showMcpConversation(mcpPending.changes[0]!.conversation!)}>
                  {t(ui, 'mcp.pendingShow')}
                </button>
              )}
              {mcpPending.changes.length > 1 && (
                <button
                  type="button"
                  className="mcp-pending-reject"
                  onClick={() => {
                    const decided = new Date().toISOString();
                    changeWith((present) => withEntries(present, entriesOf(present).filter((e) => mcpPending.changes.some((p) => p.id === e.id) && e.state === 'open').map((e) => ({ ...e, state: 'rejected' as const, decided }))));
                  }}
                >
                  {t(ui, 'mcp.pendingRejectAll')}
                </button>
              )}
              {mcpPending.sheets.map((e) => (
                <button key={e.id} type="button" className="mcp-pending-sheet" onClick={() => openNewSheet(e.id)}>
                  {t(ui, 'mcp.pendingSheet', { title: e.title })}
                </button>
              ))}
            </div>
          )}
          {tableEditor ? (
            <TablesView doc={doc} catalog={ui} diagnostics={tableDiagnostics} resolveFile={resolveFile} onChange={(next) => change(next)} assign={assignTable} />
          ) : (
            <div ref={scrollRef} className="workspace">
              {openPanes.map((id, i) => {
                const l = layerById(id)!;
                return (
                  <section
                    key={`${tab.id}:${id}`}
                    className={`layer-view${i === activeIndex ? ' active' : ''}`}
                    data-layer={id}
                    onMouseDownCapture={() => {
                      if (i === activeIndex) return;
                      setActivePane(i);
                      leaveEditing();
                    }}
                  >
                    {openPanes.length > 1 && (
                      <header className="layer-view-head">
                        {i === 0 ? (
                          <>
                            <span className="glyph">{LAYER_GLYPH[l.kind]}</span> {nameOf(l)}
                          </>
                        ) : (
                          <select data-second-page value={l.id} title={t(ui, 'menu.secondPage').replace('&', '')} onChange={(e) => chooseSecondPage(e.target.value || undefined)}>
                            <option value="">{t(ui, 'view.secondContinues')}</option>
                            {doc.layers
                              .filter((other) => other.id !== openPanes[0])
                              .map((other) => (
                                <option key={other.id} value={other.id}>
                                  {LAYER_GLYPH[other.kind]} {nameOf(other)}
                                </option>
                              ))}
                          </select>
                        )}
                        <span className="grow" />
                        <button type="button" title={t(ui, 'layers.closePane')} onClick={() => closePane(i)}>
                          ✕
                        </button>
                      </header>
                    )}
                    {l.locked && l.kind !== 'ai' && <div className="notice locked">{t(ui, 'layers.lockedNotice')}</div>}
                    {!l.visible && <div className="notice">{t(ui, 'layers.hiddenNotice')}</div>}
                    {layerContent(l, i === activeIndex)}
                  </section>
                );
              })}
            </div>
          )}
          {!tableEditor && (doc.layers.some((l) => l.kind !== 'sheet' && (inUse(l) || openPanes.includes(l.id))) || !doc.layers[0]!.visible) && (
            <LayerTabs
              shown={new Set(doc.layers.filter((l) => inUse(l) || openPanes.includes(l.id)).map((l) => l.id))}
              layers={doc.layers}
              active={layer.id}
              open={openPanes}
              catalog={ui}
              used={evaluation.used}
              commands={commands}
              nameOf={nameOf}
              onActivate={activate}
              onOpenBeside={openBeside}
              onChange={setLayers}
              onAdd={(kind) => void newLayer(kind)}
              onDelete={(id) => void deleteLayer(id)}
            />
          )}
        </ToolbarFrame>
          {startOpen && (
            <StartScreen
              catalog={ui}
              samples={samples(language)}
              picture={(id) => samplePicture(id, language)}
              recent={recent}
              onNew={() => {
                setStartOpen(false);
                if (!isPristine(tab)) commands.get('file.new')?.run();
              }}
              onOpen={() => {
                setStartOpen(false);
                commands.get('file.open')?.run();
              }}
              onSample={(id) => {
                setStartOpen(false);
                openDocument(exampleDocument(id, t(ui, 'samples.prefix'), language), undefined);
              }}
              onRecent={(path) => {
                setStartOpen(false);
                void desktop?.openPath(path).then((file) => (file ? openBytes(file.name, file.bytes, { kind: 'path', path: file.path }).then(show) : undefined));
              }}
              onHelp={() => {
                setStartOpen(false);
                setDialog('functions');
              }}
              onIntent={startIntent}
              onClose={() => setStartOpen(false)}
            />
          )}
      </div>
      <footer className="statusbar">
        <span className={errors > 0 ? 'bad' : ''}>
          {ui.severity.error}: {errors}
        </span>
        <span className={warnings > 0 ? 'warn' : ''}>
          {ui.severity.warning}: {warnings}
        </span>
        {waiting && <span className="waiting">{t(ui, 'status.waiting')}</span>}
        {/* Shown only when the calculation lasts (CSS: after 0.3 s), not at every key. */}
        {!waiting && calculating.has(tab.id) && <span className="calculating">{t(ui, 'status.calculating')}</span>}
        {checks.length > 0 && (
          <span className={failedChecks > 0 ? 'bad' : ''}>
            {t(ui, 'checks.title')}: {checks.length - failedChecks}/{checks.length} ✓
          </span>
        )}
        {revState?.latest && (
          <button type="button" className={`status-revision${revState.current ? '' : ' changed'}`} onClick={() => setDialog('revisions')}>
            {t(ui, revState.current ? 'rev.status' : 'rev.statusChanged', { label: (revState.current ?? revState.latest).label })}
          </button>
        )}
        <span className="grow" />
        {mcp?.on && (
          <button type="button" className={`status-mcp ${mcp.paused ? 'paused' : mcp.status}`} onClick={() => setDialog('mcp')}>
            MCP: {mcpStatusText(mcp, ui)}
          </button>
        )}
        <span>{Math.round(zoom * 100)} %</span>
        <span>{dirty ? t(ui, 'editor.unsaved') : t(ui, 'editor.saved')}</span>
      </footer>
      {libraryLayer && doc.layers.some((l) => l.id === libraryLayer) && (
        <TheoryLibraryDialog
          catalog={ui}
          layer={withTheoryIds(doc.layers).find((l) => l.id === libraryLayer)!}
          files={doc.files}
          language={doc.manifest.language ?? ui.locale}
          {...(tab.path !== undefined ? { sheetPath: tab.path } : {})}
          onSaved={(path) => {
            setNotice(t(ui, 'library.saved', { path }));
            void libraries.refresh();
          }}
          onClose={() => setLibraryLayer(undefined)}
        />
      )}
      {dialog === 'settings' && (
        <SettingsDialog
          catalog={ui}
          language={language}
          sizeLimit={sizeLimit}
          canvasMode={canvasMode}
          python={pythonEngine}
          pythonAskAi={pythonAskAi}
          ai={aiSettings}
          aiOn={aiOn}
          controls={controls}
          onApply={(next) => {
            setControls(next.controls);
            remember(CONTROLS_KEY, JSON.stringify(next.controls));
            setAiSettings(next.ai);
            remember(AI_SETTINGS_KEY, JSON.stringify(next.ai));
            if (next.aiKey && desktop) void desktop.aiSetKey({ provider: next.ai.provider, ...next.aiKey });
            setCanvasMode(next.canvasMode);
            remember(CANVAS_MODE_KEY, next.canvasMode);
            setPythonEngine(next.python);
            remember(PYTHON_ENGINE_KEY, next.python);
            setPythonAskAi(next.pythonAskAi);
            remember(PYTHON_ASK_AI_KEY, next.pythonAskAi ? 'yes' : 'no');
            setLanguage(next.language);
            remember(LANGUAGE_KEY, next.language);
            setSizeLimit(next.sizeLimit);
            remember(SIZE_LIMIT_KEY, String(next.sizeLimit));
          }}
          onClose={() => setDialog(undefined)}
        />
      )}
      {dialog === 'revisions' && (
        <RevisionsDialog
          catalog={ui}
          doc={doc}
          current={evaluation.main}
          state={revState}
          onFreeze={async (label, note) => change(await freezeRevision(doc, { label, ...(note ? { note } : {}) }))}
          onRemove={(label) => change(removeRevision(doc, label))}
          onOpen={(revision) =>
            void revisionDocument(revision).then((read) => {
              if (!read.document) return;
              setDialog(undefined);
              const title = t(ui, 'rev.openedTitle', { title: read.document.manifest.title, label: revision.label });
              openDocument({ ...read.document, manifest: { ...read.document.manifest, title } }, undefined, read.diagnostics);
            })
          }
          onClose={() => setDialog(undefined)}
        />
      )}
      {reread && (
        <RereadDialog
          catalog={ui}
          changes={reread.changes}
          onApply={(chosen) => {
            const target = doc.layers.find((l) => l.id === reread.layer);
            if (!target) return;
            // Each paragraph replaced where it stands now; one the user changed meanwhile stays.
            let text = target.text ?? '';
            for (const c of chosen) if (text.includes(c.old)) text = text.replace(c.old, c.text);
            setLayerText(target, text);
          }}
          onClose={() => setReread(undefined)}
        />
      )}
      {dialog === 'properties' && <PropertiesDialog catalog={ui} doc={doc} preview={(draft) => printoutHtml(draft, true)} onApply={(next) => change(next)} onClose={() => setDialog(undefined)} />}
      {dialog === 'customize' && <CustomizeDialog catalog={ui} layout={toolbars} commands={commands} onApply={changeToolbars} onClose={() => setDialog(undefined)} />}
      {dialog === 'shortcuts' && <ShortcutsDialog catalog={ui} commands={commands} onClose={() => setDialog(undefined)} />}
      {canvasEdit?.mode === 'window' && canvasEditor(canvasEdit.path, 'window')}
      {chartLook && (
        <ChartLookDialog
          catalog={ui}
          Dialog={Dialog}
          spec={chartLook.chart.spec}
          size={{ width: chartLook.chart.layout.width, height: chartLook.chart.layout.height }}
          format={chartNumber}
          base={doc.layout.chartStyle ? parseChartLook(doc.layout.chartStyle) : {}}
          own={chartLook.chart.ownLook ?? {}}
          onApply={(look) => {
            // The chart keeps of its own only what differs from the style of the calculation.
            const own = chartLookText(lookDifference(look, doc.layout.chartStyle ? parseChartLook(doc.layout.chartStyle) : undefined));
            chartLook.write(own ? `"${own}"` : undefined);
            setChartLook(undefined);
          }}
          onSaveStyle={(look) => {
            // The style of the calculation: this chart takes it, so it keeps nothing of its own.
            chartLook.write(undefined);
            const style = chartLookText(look);
            changeWith((present) => {
              const { chartStyle: _, ...layout } = present.layout;
              return { ...present, layout: style ? { ...layout, chartStyle: style } : layout };
            });
            setChartLook(undefined);
          }}
          onClose={() => setChartLook(undefined)}
        />
      )}
      {dialog === 'chart' && (
        <ChartDialog
          catalog={ui}
          sources={chartSources()}
          decimalComma={decimalComma}
          preview={previewChart}
          onApply={(line) => {
            setDialog(undefined);
            insertLine(line);
          }}
          onClose={() => setDialog(undefined)}
        />
      )}
      {dialog === 'fit' && (
        <FitDialog
          catalog={ui}
          series={fitSeries(result)}
          taken={new Set(result.values.keys())}
          charts={fitCharts(result)}
          after={currentRange()?.end ?? lineCount}
          {...(fitEdit ? { editing: fitEdit } : {})}
          preview={previewFit}
          onApply={(edits) => {
            setDialog(undefined);
            setFitEdit(undefined);
            applyFit(edits);
          }}
          onClose={() => {
            setDialog(undefined);
            setFitEdit(undefined);
          }}
        />
      )}
      {dialog === 'functions' && <FunctionHelpDialog catalog={ui} decimalComma={decimalComma} {...(helpFunction ? { initial: helpFunction } : {})} onClose={() => setDialog(undefined)} />}
      {dialog === 'matrix' && (
        <MatrixSizeDialog
          catalog={ui}
          onPick={(rows, cols) => {
            setDialog(undefined);
            insertTemplate(matrixTemplate(rows, cols));
          }}
          onClose={() => setDialog(undefined)}
        />
      )}
      {dialog === 'insertFunction' && (
        <InsertFunctionDialog
          catalog={ui}
          separator={decimalComma ? ';' : ','}
          onInsert={(name) => {
            setDialog(undefined);
            // The functions of the toolbar with their variable written out (integral(‸, x: 0 .. 1)), the others name(‸).
            insertTemplate(FUNCTION_TEMPLATES.find((f) => f.id === name)?.text ?? `${name}(‸)`);
          }}
          onClose={() => setDialog(undefined)}
        />
      )}
      {dialog === 'insertFormula' && (
        <FormulaLibraryDialog
          catalog={ui}
          entries={FORMULA_LIBRARY}
          language={formulaLanguage}
          decimalComma={decimalComma}
          sheet={sheetNames(result, currentRange()?.end ?? lineCount)}
          favourites={favourites}
          {...(formulaShown ? { initial: formulaShown } : {})}
          onToggleFavourite={(id) => {
            const next = toggleFavourite(favourites, id);
            setFavourites(next);
            remember(FAVOURITES_KEY, JSON.stringify(next));
          }}
          onInsert={(lines) => {
            setDialog(undefined);
            setFormulaShown(undefined);
            putFormulaLines(lines, currentRange()?.end ?? lineCount);
          }}
          onClose={() => {
            setDialog(undefined);
            setFormulaShown(undefined);
          }}
        />
      )}
      {dialog === 'about' && <AboutDialog catalog={ui} onClose={() => setDialog(undefined)} />}
      {dialog === 'mcp' && desktop && mcp && <McpDialog catalog={ui} desktop={desktop} state={mcp} onState={setMcp} onClose={() => setDialog(undefined)} onHelp={() => setDialog('mcpHelp')} />}
      {dialog === 'mcpHelp' && <McpHelpDialog catalog={ui} onClose={() => setDialog(undefined)} />}
      {importReport && <ImportReportDialog catalog={ui} report={importReport} onClose={() => setImportReport(undefined)} />}
      {cropping && (
        <PdfCropDialog
          catalog={ui}
          files={libraries.found}
          {...(tab.path ? { sheetPath: tab.path } : {})}
          onInsert={cropping}
          onClose={() => setCropping(undefined)}
        />
      )}
      {dialog === 'study' && (
        <StudyDialog
          catalog={ui}
          files={libraries.found}
          {...(tab.path ? { sheetPath: tab.path } : {})}
          sheetText={`${doc.manifest.title}\n${doc.source}`}
          onSave={libraries.saveStudy}
          onImport={(file, settings) => void importStudy(file, settings)}
          onClose={() => setDialog(undefined)}
        />
      )}
      <AskHost catalog={ui} title="Kalketa" />
    </div>
  );
}
