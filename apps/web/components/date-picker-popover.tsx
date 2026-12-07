"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from "lucide-react";
import { getFestivalsForDate } from "@/lib/indian-festivals";

interface DatePickerPopoverProps {
  name?: string;
  value: string;
  onChange: (nextDate: string) => void;
  placeholder?: string;
  className?: string;
}

function parseIsoDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function DatePickerPopover({
  name,
  value,
  onChange,
  placeholder = "Select date",
  className = "",
}: DatePickerPopoverProps) {
  const initialDate = parseIsoDate(value) ?? new Date();
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState({
    year: initialDate.getFullYear(),
    month: initialDate.getMonth(),
  });
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [open]);

  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleString(
    "en-US",
    { month: "long", year: "numeric" },
  );

  const todayIso = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }, []);

  const cells = useMemo(() => {
    const first = new Date(cursor.year, cursor.month, 1);
    const startWeekday = first.getDay();
    const totalDays = new Date(cursor.year, cursor.month + 1, 0).getDate();
    const grid: Array<{ dateStr: string | null; day: number | null }> = [];
    for (let i = 0; i < startWeekday; i += 1) {
      grid.push({ dateStr: null, day: null });
    }
    for (let d = 1; d <= totalDays; d += 1) {
      const mm = String(cursor.month + 1).padStart(2, "0");
      const dd = String(d).padStart(2, "0");
      grid.push({ dateStr: `${cursor.year}-${mm}-${dd}`, day: d });
    }
    return grid;
  }, [cursor.month, cursor.year]);

  function shiftMonth(delta: number) {
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
  }

  function handleOpenToggle() {
    if (!open) {
      const target = parseIsoDate(value) ?? new Date();
      setCursor({ year: target.getFullYear(), month: target.getMonth() });
    }
    setOpen((prev) => !prev);
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {name && <input type="hidden" name={name} value={value} />}

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={handleOpenToggle}
          className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-sm text-slate-900 hover:border-emerald-500 focus:border-emerald-500 focus:outline-none"
        >
          <span className={value ? "text-slate-900 font-medium" : "text-slate-400"}>
            {value || placeholder}
          </span>
          <CalendarIcon className="h-4 w-4 text-slate-500 shrink-0" />
        </button>

        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Clear scheduled date"
            className="rounded-lg border border-slate-200 p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-[290px] rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="rounded-md p-1 text-slate-600 hover:bg-slate-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-xs font-semibold text-slate-900">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="rounded-md p-1 text-slate-600 hover:bg-slate-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-slate-400 mb-1">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((cell, idx) => {
              if (!cell.dateStr || !cell.day) {
                return <div key={`blank-${idx}`} className="h-8" />;
              }
              const dateStr = cell.dateStr;
              const isSelected = value === dateStr;
              const isToday = todayIso === dateStr;
              const festivals = getFestivalsForDate(dateStr);
              const festivalTooltip = festivals.map((f) => f.name).join(" · ");

              return (
                <button
                  key={dateStr}
                  type="button"
                  title={festivalTooltip || dateStr}
                  onClick={() => {
                    onChange(dateStr);
                    setOpen(false);
                  }}
                  className={`relative flex h-8 flex-col items-center justify-center rounded-lg text-xs transition ${
                    isSelected
                      ? "bg-emerald-600 font-semibold text-white"
                      : isToday
                        ? "border border-emerald-400 bg-emerald-50 font-semibold text-emerald-800"
                        : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <span>{cell.day}</span>
                  {festivals.length > 0 && (
                    <span
                      className={`h-1 w-1 rounded-full ${
                        isSelected ? "bg-amber-200" : "bg-amber-500"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
            <span className="text-slate-400 inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              Festival / Holiday
            </span>
            <button
              type="button"
              onClick={() => {
                onChange(todayIso);
                setOpen(false);
              }}
              className="font-semibold text-emerald-700 hover:text-emerald-600"
            >
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
