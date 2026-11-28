import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';

export interface MonthSel {
  year: number;
  month: number; // 0-11
  day: number | null; // día puntual dentro del mes, o null = todo el mes
}

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const DOW = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export const selLabel = (s: MonthSel) => (s.day ? `${s.day} de ${MESES[s.month].toLowerCase()} ${s.year}` : `${MESES[s.month]} ${s.year}`);

/**
 * Calendario para elegir un mes (y si se quiere, un día de ese mes).
 * `counts` recibe "YYYY-MM" o "YYYY-MM-DD" y devuelve cuántos pedidos hubo, para mostrarlo en el calendario.
 */
export function MonthPicker({ value, onChange, counts }: { value: MonthSel; onChange: (v: MonthSel) => void; counts: Map<string, number> }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(value.year);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setYear(value.year);
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, value.year]);

  const key = (y: number, m: number, d?: number) => `${y}-${String(m + 1).padStart(2, '0')}${d ? `-${String(d).padStart(2, '0')}` : ''}`;
  const now = new Date();

  const days = useMemo(() => {
    const first = new Date(value.year, value.month, 1);
    const lead = (first.getDay() + 6) % 7;
    const n = new Date(value.year, value.month + 1, 0).getDate();
    return [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => i + 1)] as (number | null)[];
  }, [value.year, value.month]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-amber-400 text-gray-900"
      >
        <CalendarDays className="w-4 h-4" /> {selLabel(value)} <ChevronDown className="w-4 h-4" />
      </button>

      {open && (
        <div className="absolute z-30 mt-2 left-0 w-[320px] rounded-2xl border border-gray-200 bg-white shadow-xl p-4" role="dialog" aria-label="Elegir mes">
          <div className="flex items-center justify-between mb-2">
            <button type="button" className="p-1.5 rounded-lg hover:bg-gray-100" onClick={() => setYear(y => y - 1)} aria-label="Año anterior">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-semibold">{year}</span>
            <button
              type="button"
              className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-30"
              disabled={year >= now.getFullYear()}
              onClick={() => setYear(y => y + 1)}
              aria-label="Año siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {MESES_CORTOS.map((m, i) => {
              const c = counts.get(key(year, i)) ?? 0;
              const sel = value.year === year && value.month === i;
              const future = year > now.getFullYear() || (year === now.getFullYear() && i > now.getMonth());
              return (
                <button
                  key={m}
                  type="button"
                  disabled={future}
                  onClick={() => onChange({ year, month: i, day: null })}
                  aria-pressed={sel}
                  className={`rounded-lg py-1.5 text-sm ${
                    sel ? 'bg-gray-900 text-white' : future ? 'text-gray-300' : c ? 'hover:bg-gray-100 text-gray-900' : 'hover:bg-gray-50 text-gray-400'
                  }`}
                >
                  <div className="font-medium">{m}</div>
                  <div className={`text-[10px] ${sel ? 'text-white/70' : 'text-gray-400'}`}>{future ? '' : c}</div>
                </button>
              );
            })}
          </div>

          <div className="mt-4 pt-3 border-t border-gray-100">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold">{MESES[value.month]} {value.year}</span>
              <button
                type="button"
                onClick={() => {
                  onChange({ ...value, day: null });
                  setOpen(false);
                }}
                className={`text-xs rounded-full px-2.5 py-1 ${value.day === null ? 'bg-amber-100 text-amber-800' : 'text-gray-600 hover:bg-gray-100'}`}
              >
                Todo el mes
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center">
              {DOW.map((d, i) => (
                <span key={i} className="text-[10px] font-semibold text-gray-400">
                  {d}
                </span>
              ))}
              {days.map((d, i) => {
                if (!d) return <span key={i} />;
                const c = counts.get(key(value.year, value.month, d)) ?? 0;
                const sel = value.day === d;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      onChange({ ...value, day: sel ? null : d });
                      setOpen(false);
                    }}
                    aria-label={`${d}: ${c} pedidos`}
                    aria-pressed={sel}
                    className={`rounded-md py-1 text-xs ${sel ? 'bg-gray-900 text-white' : c ? 'hover:bg-gray-100 text-gray-900' : 'text-gray-300 hover:bg-gray-50'}`}
                  >
                    <div>{d}</div>
                    <div className={`text-[9px] leading-none ${sel ? 'text-white/70' : c ? 'text-amber-600' : 'text-transparent'}`}>{c || '·'}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
