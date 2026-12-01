export type PrintPaperMode =
  | 'a4-portrait'
  | 'a4-landscape'
  | 'continuous-half'
  | 'continuous-full';

export type PrintScope = 'full' | 'timbangan-slip' | 'payment-slip';

export interface PrintProfile {
  mode: PrintPaperMode;
  group: 'A4' | 'Continuous';
  label: string;
  shortLabel: string;
  paperDimensions: string;
  printerType: string;
  cssPageSize: string;
  cssMargin: string;
}

export const PRINT_PROFILES: PrintProfile[] = [
  {
    mode: 'a4-portrait',
    group: 'A4',
    label: 'Kertas A4 — Portrait',
    shortLabel: 'A4 Portrait',
    paperDimensions: '210 × 297 mm',
    printerType: 'Printer Laser / Inkjet',
    cssPageSize: 'A4 portrait',
    cssMargin: '12mm',
  },
  {
    mode: 'a4-landscape',
    group: 'A4',
    label: 'Kertas A4 — Landscape',
    shortLabel: 'A4 Landscape',
    paperDimensions: '297 × 210 mm',
    printerType: 'Printer Laser / Inkjet (Tabel Lebar)',
    cssPageSize: 'A4 landscape',
    cssMargin: '10mm',
  },
  {
    mode: 'continuous-half',
    group: 'Continuous',
    label: 'Kertas Continuous 9.5" × 5.5" (½ Folio)',
    shortLabel: 'Continuous 9.5×5.5"',
    paperDimensions: '241 × 140 mm',
    printerType: 'Printer Dot Matrix (Slip SPB / Nota)',
    cssPageSize: '241mm 140mm',
    cssMargin: '5mm 8mm',
  },
  {
    mode: 'continuous-full',
    group: 'Continuous',
    label: 'Kertas Continuous 9.5" × 11" (Utuh)',
    shortLabel: 'Continuous 9.5×11"',
    paperDimensions: '241 × 279 mm',
    printerType: 'Printer Dot Matrix (Laporan Penuh)',
    cssPageSize: '241mm 279mm',
    cssMargin: '6mm 8mm',
  },
];

const STORAGE_KEY = 'sim_ops_preferred_print_mode';
const DYNAMIC_STYLE_ID = 'dynamic-print-page-style';

export function getPreferredPrintMode(): PrintPaperMode {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (
      saved === 'a4-portrait' ||
      saved === 'a4-landscape' ||
      saved === 'continuous-half' ||
      saved === 'continuous-full'
    ) {
      return saved;
    }
  } catch {
    // Ignore storage access restriction
  }
  return 'a4-portrait';
}

export function setPreferredPrintMode(mode: PrintPaperMode): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Ignore storage access restriction
  }
}

export function getPrintProfile(mode: PrintPaperMode): PrintProfile {
  return PRINT_PROFILES.find((p) => p.mode === mode) || PRINT_PROFILES[0];
}

export function triggerPrint(
  mode: PrintPaperMode,
  scope: PrintScope = 'full'
): void {
  const profile = getPrintProfile(mode);
  setPreferredPrintMode(mode);

  let styleEl = document.getElementById(
    DYNAMIC_STYLE_ID
  ) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = DYNAMIC_STYLE_ID;
    document.head.appendChild(styleEl);
  }

  styleEl.textContent = `@media print { @page { size: ${profile.cssPageSize}; margin: ${profile.cssMargin}; } }`;

  document.body.dataset.printMode = mode;
  document.body.dataset.printScope = scope;

  const badgeEl = document.getElementById('print-format-indicator');
  if (badgeEl) {
    badgeEl.textContent = `${profile.label} (${profile.paperDimensions} · ${profile.printerType})`;
  }

  let cleanedUp = false;
  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    delete document.body.dataset.printScope;
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);
  // Allow one animation frame for DOM/style updates before OS print dialog opens
  requestAnimationFrame(() => {
    window.print();
    setTimeout(cleanup, 2500);
  });
}
