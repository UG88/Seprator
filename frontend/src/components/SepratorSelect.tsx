import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  swatchColor?: string;
  secondarySwatch?: string;
  hint?: string;
}

interface SepratorSelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  prefixIcon?: React.ReactNode;
  className?: string;
  align?: 'left' | 'right';
}

export const SepratorSelect: React.FC<SepratorSelectProps> = ({
  value,
  options,
  onChange,
  ariaLabel,
  prefixIcon,
  className = '',
  align = 'left',
}) => {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(() =>
    Math.max(
      0,
      options.findIndex((o) => o.value === value)
    )
  );
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightIdx((i) => Math.min(options.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && options[highlightIdx]) {
        e.preventDefault();
        onChange(options[highlightIdx].value);
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, highlightIdx, options, onChange]);

  const handleToggle = () => {
    if (!open) {
      const idx = options.findIndex((o) => o.value === value);
      setHighlightIdx(idx >= 0 ? idx : 0);
    }
    setOpen((o) => !o);
  };

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={handleToggle}
        className="seprator-control flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="flex min-w-0 items-center gap-2">
          {prefixIcon}
          {selected?.swatchColor && (
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
              style={{ backgroundColor: selected.swatchColor }}
            />
          )}
          <span className="truncate font-medium text-seprator-text">{selected?.label}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-seprator-muted transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          onWheel={(e) => e.stopPropagation()}
          className={`seprator-glass seprator-scroll-contain overscroll-contain absolute z-50 mt-1.5 max-h-64 min-w-[12rem] w-full overflow-y-auto p-1 shadow-2xl ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          style={{ backgroundColor: 'var(--seprator-card-solid)', overscrollBehavior: 'contain' }}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === highlightIdx;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setHighlightIdx(idx)}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                  isSelected
                    ? 'bg-seprator-primary/20 text-seprator-text'
                    : isHighlighted
                      ? 'bg-seprator-surface text-seprator-text'
                      : 'text-seprator-muted hover:text-seprator-text'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {opt.swatchColor && (
                    <span className="flex shrink-0 items-center -space-x-1">
                      <span
                        className="h-3 w-3 rounded-full border border-white/25"
                        style={{ backgroundColor: opt.swatchColor }}
                      />
                      {opt.secondarySwatch && (
                        <span
                          className="h-3 w-3 rounded-full border border-white/25"
                          style={{ backgroundColor: opt.secondarySwatch }}
                        />
                      )}
                    </span>
                  )}
                  <span className="truncate font-medium">{opt.label}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {opt.hint && <span className="font-mono text-[10px] text-seprator-subtle">{opt.hint}</span>}
                  {isSelected && <Check className="h-3.5 w-3.5 text-seprator-primary" />}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
