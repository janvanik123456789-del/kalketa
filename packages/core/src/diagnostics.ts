/**
 * Diagnostics: errors, warnings and infos reported by the core.
 *
 * The core never produces human-readable text. It reports a code plus
 * parameters; the i18n layer turns them into a message in the user's language.
 */

export type Severity = 'error' | 'warning' | 'info';

/** Location in the source. Lines and columns are 1-based; `offset` is 0-based. */
export interface Span {
  readonly offset: number;
  readonly length: number;
  readonly line: number;
  readonly column: number;
}

export type DiagnosticParams = Readonly<Record<string, string | number>>;

export interface Diagnostic {
  readonly code: DiagnosticCode;
  readonly severity: Severity;
  readonly span: Span;
  readonly params: DiagnosticParams;
}

export const DIAGNOSTIC_SEVERITY = {
  // Lexing and parsing
  'E-UNEXPECTED-CHAR': 'error',
  'E-UNTERMINATED-STRING': 'error',
  'E-SYNTAX': 'error',
  'E-PICTURE-SYNTAX': 'error',
  'E-MISSING-OPERATOR': 'error',
  'E-ASSIGN-WITH-EQUALS': 'error',
  'E-UNSUPPORTED': 'error',
  'I-AMBIGUOUS-UNIT': 'info',
  'I-DID-YOU-MEAN': 'info',
  'W-BARE-UNIT': 'warning',

  // Names
  'E-UNDEFINED': 'error',
  'E-DEFINED-LATER': 'error',
  'E-REDEFINED': 'error',
  'E-RESERVED': 'error',
  'I-DEPENDENCY-FAILED': 'info',

  // Units and values
  'E-UNKNOWN-UNIT': 'error',
  'E-UNIT-MISMATCH': 'error',
  'E-TARGET-UNIT': 'error',
  'E-ABS-TEMP': 'error',
  'W-ABS-TEMP-MUL': 'warning',
  'W-TEMP-AS-DIFFERENCE': 'warning',
  'W-TEMP-ABSOLUTE-AS-DIFFERENCE': 'warning',
  'W-SOLVE-MORE-ROOTS': 'warning',
  'W-ROOTS-CLOSE': 'warning',
  'W-DERIVATIVE-KINK': 'warning',
  'W-POLE': 'warning',
  'W-INTERP-BEYOND': 'warning',
  'W-ILL-CONDITIONED': 'warning',
  'W-NAME-AS-UNIT': 'warning',
  'W-TURNS-IN-POWER': 'warning',
  'W-PLOT-LOG-VALUES': 'warning',
  'W-TEMP-LOW-KELVIN': 'warning',
  'E-POWER-DIM': 'error',
  'E-TYPE': 'error',
  'E-DIV-ZERO': 'error',
  'E-NOT-FINITE': 'error',
  'E-COMPLEX-ARG': 'error',
  'E-COMPLEX-ORDER': 'error',
  'E-INDEX': 'error',
  'E-DATE-INVALID': 'error',
  'E-DATE-ARITHMETIC': 'error',
  'E-DAY-BASIS': 'error',
  'E-VECTOR-LENGTH': 'error',
  'E-RANGE-SIZE': 'error',
  'E-NO-PAYBACK': 'error',

  // Functions
  'E-FUNC-UNKNOWN': 'error',
  'E-FUNC-ARITY': 'error',
  'E-FUNC-ARG-DIM': 'error',
  'E-DOMAIN': 'error',
  'E-NAMED-ARG': 'error',
  'E-CALCULUS-FORM': 'error',
  'E-MATRIX-SHAPE': 'error',
  'E-MATRIX-PRODUCT': 'error',
  'E-MATRIX-SUM': 'error',
  'E-MATRIX-SUM-NUMBER': 'error',
  'E-MATRIX-SUM-SERIES': 'error',
  'E-MATRIX-DIVIDE': 'error',
  'E-MATRIX-ROWS': 'error',
  'E-MATRIX-COLS': 'error',
  'E-MATRIX-SIZE': 'error',
  'E-MATRIX-SQUARE': 'error',
  'E-MATRIX-UNITS': 'error',
  'E-MATRIX-SINGULAR': 'error',
  'E-MATRIX-NEAR-SINGULAR': 'error',
  'W-COND-BEYOND-DOUBLE': 'warning',
  'W-DET-OUT-OF-RANGE': 'warning',
  'E-DET-NO-DIGITS': 'error',
  'E-MATRIX-SYMMETRIC': 'error',
  'E-RANGE-PLACE': 'error',
  'W-CALCULUS-ACCURACY': 'warning',
  'W-FRACTION-BEFORE-UNIT': 'warning',
  'W-POWER-FRACTION': 'warning',
  'W-UNDERFLOW': 'warning',
  'W-POWER-PRECISION': 'warning',
  'W-ODE-ACCURACY': 'warning',
  'W-ODE-SMALL': 'warning',
  'E-ODE-SINGULAR': 'error',
  'E-ODE-STIFF': 'error',
  'E-ODE-STEPS': 'error',
  'E-SOLVE-VALUE-FORM': 'error',
  'E-FIRST-NONE': 'error',
  'E-FIRST-WHOLE': 'error',
  'E-PLOT-FORM': 'error',
  'E-PLOT-PLACE': 'error',
  'E-PLOT-UNITS': 'error',
  'E-PLOT-SERIES': 'error',
  'E-PLOT-KIND': 'error',
  'E-PLOT-RANGE': 'error',
  'E-PLOT-SAMPLES': 'error',
  'E-PLOT-POSITION': 'error',
  'E-DERIVE-STEP': 'error',
  'E-DERIVE-UNITS': 'error',
  'W-DERIVE-UNVERIFIED': 'warning',
  'I-DECIMALS-PRECISION': 'info',
  'W-FORMAT': 'warning',
  'E-CITATION': 'error',
  'W-CITE-UNKNOWN': 'warning',
  'W-EQ-REF-UNKNOWN': 'warning',
  'W-TEXT-NAME': 'warning',
  'W-TEXT-VALUE': 'warning',
  'W-EXAMPLE-VALUE': 'warning',
  'W-MIXED-SCRIPT': 'warning',
  'W-PLOT-NO-AREA': 'warning',
  'W-PLOT-NO-POINTS': 'warning',
  'W-PLOT-NO-TANGENT': 'warning',
  'W-PLOT-NO-YLIM': 'warning',
  'W-PLOT-NO-CENTER': 'warning',
  'W-PLOT-YLIM-HIDES': 'warning',
  'E-NO-BOUNDS': 'error',
  'E-SOLVE-ROOTS': 'error',
  'E-SOLVE-CONDITIONS': 'error',
  'E-PLUS-MINUS': 'error',
  'E-PLOT-YLIM': 'error',
  'E-PLOT-LEVELS': 'error',
  'E-PLOT-VIEW': 'error',
  'E-PLOT-CUT': 'error',
  'E-PLOT-AREA': 'error',
  'E-PLOT-POINTS': 'error',
  'E-ROOTS-POLYNOMIAL': 'error',
  'E-SOLVE-INEQUALITY': 'error',
  'E-SOLVE-RELATION': 'error',
  'E-PLOT-IMPLICIT': 'error',
  'E-SOLVE-SIDE': 'error',
  'E-FIT-FORM': 'error',
  'E-FIT-KIND': 'error',
  'E-FIT-POINTS': 'error',
  'E-FIT-FORM-SIZE': 'error',
  'E-POLYFIT-DEGREE': 'error',
  'E-INTERP-METHOD': 'error',
  'E-INTERP-POINTS': 'error',
  'E-INTERP-X': 'error',
  'E-INTERP-RANGE': 'error',
  'E-FIT-POSITIVE': 'error',
  'E-FIT-ABS-X': 'error',
  'E-FIT-SINGULAR': 'error',
  'E-PLOT-LENGTH': 'error',
  'E-NOT-FUNCTION': 'error',
  'E-FUNCTION-UNCALLED': 'error',
  'E-RECURSION': 'error',
  'E-TIME-LIMIT': 'error',

  // Solver
  'E-SOLVE-COUNT': 'error',
  'E-SOLVE-NO-ROOT': 'error',
  'E-SOLVE-UNDERFLOW': 'error',
  'E-SOLVE-NO-CONVERGENCE': 'error',
  'E-SOLVE-SINGULAR': 'error',

  // Blocks
  'E-BLOCK-INPUT': 'error',
  'E-BLOCK-ERROR': 'error',
  'E-BLOCK-OUTPUT': 'error',

  // Tables
  'E-TABLE-SCHEMA': 'error',
  'E-TABLE-CELL': 'error',
  'W-TABLE-UNIT': 'warning',
  'E-TABLE-KEY': 'error',
  'E-TABLE-COLUMN': 'error',
  'E-TABLE-EMPTY': 'error',
  'E-TABLE-FORMULA': 'error',
  'E-TABLE-ROWS': 'error',
  'E-SOLVE-GUESS-UNIT': 'error',
  'E-INTEGRAL-DIVERGES': 'error',
  'E-BEAM-OUTSIDE': 'error',
  'E-BEAM-UNSTABLE': 'error',
  'W-BEAM-EQUILIBRIUM': 'warning',
  'E-ODE-GUESS': 'error',
  'E-EIGEN-NO-CONVERGENCE': 'error',
  'E-NULLSPACE-NONE': 'error',
  'E-FORMULA': 'error',
  'E-EXPR-DEPTH': 'error',
  'E-PREV-PLACE': 'error',
  'E-PREV-FORM': 'error',
  'E-PREV-START': 'error',
  'E-ODE-RANGE': 'error',
  'E-ODE-FORM': 'error',
  'E-ODE-CONDITION': 'error',
  'E-ODE-CONDITIONS': 'error',
  'E-ODE-POINT': 'error',
  'E-ODE-ORDER': 'error',
  'E-TABLE-NO-MATCH': 'error',
  'E-TABLE-INTERPOLATE': 'error',
  'W-EXTRAPOLATION': 'warning',
  'W-LOOKALIKE-NAME': 'warning',
  'W-TABLE-NOT-MONOTONIC': 'warning',
  'W-TABLE-ROWS-SKIPPED': 'warning',
  // Variants of a calculation (table Varianty: {variants=B}, compare(Varianty, M, σ))
  'E-VARIANT-UNKNOWN': 'error',
  'E-COMPARE-TABLE': 'error',
  'E-COMPARE-ARG': 'error',
  'E-COMPARE-PLACE': 'error',
  'W-COMPARE-FAILED': 'warning',

  // Sheet files
  'E-FILE-INVALID': 'error',
  'E-FILE-VERSION': 'error',
  'W-FILE-HASH': 'warning',
  'W-REVISION-HASH': 'warning',
} as const satisfies Record<string, Severity>;

export type DiagnosticCode = keyof typeof DIAGNOSTIC_SEVERITY;

export function diagnostic(code: DiagnosticCode, span: Span, params: DiagnosticParams = {}): Diagnostic {
  return { code, severity: DIAGNOSTIC_SEVERITY[code], span, params };
}

/** Thrown inside the core to abort evaluation of one statement. */
export class CalcError extends Error {
  constructor(readonly diagnostic: Diagnostic) {
    super(diagnostic.code);
    this.name = 'CalcError';
  }
}

export function fail(code: DiagnosticCode, span: Span, params: DiagnosticParams = {}): never {
  throw new CalcError(diagnostic(code, span, params));
}

/** A name the line reads has no value, as its own line failed: the line is blocked, not wrong itself. */
export class DependencyFailed extends Error {
  constructor(readonly variable: string) {
    super(variable);
  }
}
