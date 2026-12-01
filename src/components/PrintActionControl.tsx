import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Printer } from 'lucide-react';
import {
  getPreferredPrintMode,
  PRINT_PROFILES,
  PrintPaperMode,
  PrintScope,
  triggerPrint,
} from '../lib/printUtils';

interface PrintActionControlProps {
  label?: string;
  compact?: boolean;
  printScope?: PrintScope;
  recommendedMode?: PrintPaperMode;
}

export const PrintActionControl: React.FC<PrintActionControlProps> = ({
  label = 'Cetak Printer',
  compact = false,
  printScope = 'full',
  recommendedMode,
}) => {
  const [open, setOpen] = useState(false);
  const [preferredMode, setPreferredMode] = useState<PrintPaperMode>(() =>
    recommendedMode || getPreferredPrintMode()
  );
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSelectPrint = (mode: PrintPaperMode) => {
    setPreferredMode(mode);
    setOpen(false);
    triggerPrint(mode, printScope);
  };

  const a4Profiles = PRINT_PROFILES.filter((p) => p.group === 'A4');
  const continuousProfiles = PRINT_PROFILES.filter(
    (p) => p.group === 'Continuous'
  );

  return (
    <div ref={containerRef} className="no-print relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-3 py-2 text-xs'
        }`}
      >
        <Printer className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-1.5 w-80 rounded-lg border border-slate-200 bg-white p-2 shadow-lg"
        >
          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Kertas A4 · Printer Laser / Inkjet
          </div>
          <div className="space-y-1">
            {a4Profiles.map((profile) => {
              const isSelected = preferredMode === profile.mode;
              return (
                <button
                  key={profile.mode}
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelectPrint(profile.mode)}
                  className={`flex w-full items-start justify-between gap-2 rounded-md px-2.5 py-2 text-left transition-colors ${
                    isSelected
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      {profile.label}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {profile.printerType}
                    </div>
                  </div>
                  <span className="font-mono-tabular shrink-0 text-[10px] font-medium text-slate-500">
                    {profile.paperDimensions}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="my-1.5 border-t border-slate-100" />

          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Kertas Continuous · Printer Dot Matrix
          </div>
          <div className="space-y-1">
            {continuousProfiles.map((profile) => {
              const isSelected = preferredMode === profile.mode;
              return (
                <button
                  key={profile.mode}
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelectPrint(profile.mode)}
                  className={`flex w-full items-start justify-between gap-2 rounded-md px-2.5 py-2 text-left transition-colors ${
                    isSelected
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      {profile.label}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {profile.printerType}
                    </div>
                  </div>
                  <span className="font-mono-tabular shrink-0 text-[10px] font-medium text-slate-500">
                    {profile.paperDimensions}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
