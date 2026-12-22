import React, { useEffect, useRef, useState } from "react";
import { Calendar } from "lucide-react";

interface DateInputProps {
  value: string;
  onChange: (value: string) => void;
  title?: string;
  ariaLabel?: string;
  className?: string;
  inputClassName?: string;
  compact?: boolean;
}

function isValidCompleteDate(val: string): boolean {
  if (val === "") return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const year = Number(val.slice(0, 4));
  if (year < 1900 || year > 2100) return false;
  const month = Number(val.slice(5, 7));
  const day = Number(val.slice(8, 10));
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export const DateInput: React.FC<DateInputProps> = ({
  value,
  onChange,
  title,
  ariaLabel,
  className = "",
  inputClassName = "",
  compact = false,
}) => {
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const handleOpenPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    const withPicker = el as HTMLInputElement & { showPicker?: () => void };
    if (typeof withPicker.showPicker === "function") {
      try {
        withPicker.showPicker();
      } catch {
        el.click();
      }
    } else {
      el.click();
    }
  };

  return (
    <div
      className={`inline-flex items-center rounded-lg border border-slate-700/80 bg-slate-950 focus-within:border-rose-500 transition ${
        compact ? "px-1.5 py-0.5 gap-1" : "px-2.5 py-1.5 gap-1.5"
      } ${className}`}
      title={title}
    >
      <input
        ref={inputRef}
        type="date"
        min="1900-01-01"
        max="2100-12-31"
        aria-label={ariaLabel ?? title}
        value={draft}
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next);
          if (isValidCompleteDate(next) && next !== value) {
            onChange(next);
          }
        }}
        onBlur={() => {
          if (isValidCompleteDate(draft)) {
            if (draft !== value) {
              onChange(draft);
            }
          } else {
            setDraft(value);
          }
        }}
        className={`tymio-date-input bg-transparent text-slate-200 focus:outline-none ${
          compact ? "text-[11px] w-[6.2rem]" : "text-xs sm:text-sm"
        } ${inputClassName}`}
      />
      <button
        type="button"
        onClick={handleOpenPicker}
        title="Abrir calendario"
        aria-label="Abrir calendario"
        className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition"
      >
        <Calendar className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} />
      </button>
    </div>
  );
};
