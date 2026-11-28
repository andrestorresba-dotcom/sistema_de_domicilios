import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CalendarClock, ChevronLeft, ChevronRight, Copy, Pencil, Plus, Printer, Users } from 'lucide-react';
import { authErrorMessage, useAuth } from '../../lib/auth';
import {
  AREAS,
  DIAS,
  DIAS_CORTOS,
  TURNOS_RAPIDOS,
  addDays,
  areaLabel,
  fmtHoras,
  mondayOf,
  replaceSemana,
  saveEmpleado,
  setTurno,
  todayIndex,
  turnoHoras,
  turnoTexto,
  useEmpleados,
  useSemana,
  weekLabel,
  ymd,
  type Area,
  type Empleado,
  type Turno,
  type Turnos,
} from '../../lib/horarios';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { Card, Modal, PageHeader, ReadOnlyBadge, btnPrimary, btnSecondary, inputCls } from '../pos/shared';
import { printHorario } from './printHorario';

type Filtro = 'todos' | Area;

export function Horarios() {
  const { isAdmin, profile } = useAuth();
  const { empleados, loading } = useEmpleados();
  const [monday, setMonday] = useState(() => mondayOf());
  const weekId = ymd(monday);
  const { turnos } = useSemana(weekId);
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [editing, setEditing] = useState<{ emp: Empleado; dia: number } | null>(null);
  const [showEmpleados, setShowEmpleados] = useState(false);
  const [copying, setCopying] = useState(false);

  const activos = empleados.filter(e => e.activo);
  const isThisWeek = weekId === ymd(mondayOf());
  const hoy = todayIndex();
  const areas = AREAS.filter(a => filtro === 'todos' || a.id === filtro);
  const by = profile?.name ?? 'Administrador';

  const copiarAnterior = async () => {
    const prevId = ymd(addDays(monday, -7));
    setCopying(true);
    try {
      const snap = await getDoc(doc(db, 'horarios', prevId));
      const prev = (snap.exists() ? snap.data().turnos : null) as Turnos | null;
      if (!prev || Object.keys(prev).length === 0) {
        toast.error('La semana anterior no tiene horario');
        return;
      }
      if (Object.keys(turnos).length && !window.confirm('Esta semana ya tiene turnos. ¿Reemplazarlos por los de la semana anterior?')) return;
      const vigentes = Object.fromEntries(Object.entries(prev).filter(([id]) => activos.some(e => e.id === id)));
      await replaceSemana(weekId, vigentes, by);
      toast.success('Se copió el horario de la semana anterior');
    } catch (e) {
      toast.error(authErrorMessage(e));
    } finally {
      setCopying(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <PageHeader
        title="Horarios del personal"
        subtitle={`Semana del ${weekLabel(monday)}`}
        actions={
          <>
            <button className={btnSecondary} onClick={() => printHorario(monday, activos, turnos, filtro)} disabled={!activos.length}>
              <Printer className="w-4 h-4" /> Imprimir
            </button>
            {isAdmin ? (
              <>
                <button className={btnSecondary} onClick={copiarAnterior} disabled={copying || !activos.length}>
                  <Copy className="w-4 h-4" /> Copiar semana anterior
                </button>
                <button className={btnPrimary} onClick={() => setShowEmpleados(true)}>
                  <Users className="w-4 h-4" /> Empleados
                </button>
              </>
            ) : (
              <ReadOnlyBadge text="Solo el administrador arma el horario" />
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="inline-flex items-center rounded-xl border border-gray-200 bg-white p-1">
          <button className="p-2 rounded-lg hover:bg-gray-100" onClick={() => setMonday(addDays(monday, -7))} aria-label="Semana anterior">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${isThisWeek ? 'bg-gray-900 text-white' : 'hover:bg-gray-100'}`}
            onClick={() => setMonday(mondayOf())}
          >
            Esta semana
          </button>
          <button className="p-2 rounded-lg hover:bg-gray-100" onClick={() => setMonday(addDays(monday, 7))} aria-label="Semana siguiente">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Área">
          {([{ id: 'todos', label: 'Todos' }, ...AREAS] as { id: Filtro; label: string }[]).map(a => {
            const n = a.id === 'todos' ? activos.length : activos.filter(e => e.area === a.id).length;
            return (
              <button
                key={a.id}
                aria-pressed={filtro === a.id}
                onClick={() => setFiltro(a.id)}
                className={`px-3 py-1.5 rounded-full text-sm font-medium border ${
                  filtro === a.id ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                }`}
              >
                {a.label} <span className="opacity-60">{n}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <p className="text-gray-500 py-12 text-center">Cargando…</p>
      ) : activos.length === 0 ? (
        <Card>
          <div className="text-center py-10">
            <CalendarClock className="w-12 h-12 mx-auto text-gray-300" />
            <p className="mt-3 font-semibold text-gray-900">Aún no hay empleados</p>
            <p className="text-sm text-gray-500">Agrega a los domiciliarios, meseros, cocina y polleros para armar el horario.</p>
            {isAdmin && (
              <button className={`${btnPrimary} mt-4`} onClick={() => setShowEmpleados(true)}>
                <Plus className="w-4 h-4" /> Agregar empleados
              </button>
            )}
          </div>
        </Card>
      ) : (
        <>
          {isThisWeek && <HoyTrabajan activos={activos} turnos={turnos} areas={areas.map(a => a.id)} />}

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="text-left font-semibold text-gray-500 px-4 py-3 w-56">Empleado</th>
                  {DIAS_CORTOS.map((d, i) => {
                    const date = addDays(monday, i);
                    const isToday = isThisWeek && i === hoy;
                    const working = activos.filter(e => areas.some(a => a.id === e.area) && turnoHoras(turnos[e.id]?.[i]) > 0).length;
                    return (
                      <th key={d} className={`px-2 py-3 font-semibold text-center ${isToday ? 'bg-amber-50 text-amber-800' : 'text-gray-500'}`}>
                        <div>
                          {d} {date.getDate()}
                        </div>
                        <div className="text-xs font-normal opacity-70">{working} trabajan</div>
                      </th>
                    );
                  })}
                  <th className="px-3 py-3 font-semibold text-gray-500 text-right">Horas</th>
                </tr>
              </thead>
              <tbody>
                {areas.map(area => {
                  const rows = activos.filter(e => e.area === area.id);
                  if (!rows.length) return null;
                  return [
                    <tr key={`h-${area.id}`} className="bg-gray-50/70">
                      <td colSpan={9} className="px-4 py-2">
                        <span className={`inline-block text-xs font-semibold rounded-full border px-2.5 py-0.5 ${area.color}`}>{area.label}</span>
                      </td>
                    </tr>,
                    ...rows.map(emp => {
                      const semana = turnos[emp.id] ?? {};
                      const total = DIAS.reduce((s, _, i) => s + turnoHoras(semana[i]), 0);
                      return (
                        <tr key={emp.id} className="border-t border-gray-100">
                          <td className="px-4 py-2">
                            <div className="font-medium text-gray-900">{emp.nombre}</div>
                            {emp.telefono && <div className="text-xs text-gray-500">{emp.telefono}</div>}
                          </td>
                          {DIAS.map((_, i) => {
                            const t = semana[i];
                            const libre = t && 'libre' in t;
                            const isToday = isThisWeek && i === hoy;
                            return (
                              <td key={i} className={`px-1.5 py-1.5 text-center ${isToday ? 'bg-amber-50/60' : ''}`}>
                                <button
                                  type="button"
                                  disabled={!isAdmin}
                                  onClick={() => setEditing({ emp, dia: i })}
                                  aria-label={`Turno de ${emp.nombre} el ${DIAS[i]}: ${turnoTexto(t) || 'sin asignar'}`}
                                  className={`w-full min-h-10 rounded-lg px-1.5 py-1.5 text-xs leading-tight transition-colors ${
                                    !t
                                      ? 'text-gray-300 border border-dashed border-gray-200 enabled:hover:border-gray-400 enabled:hover:text-gray-500'
                                      : libre
                                        ? 'bg-gray-100 text-gray-500'
                                        : `border ${area.color} font-medium`
                                  }`}
                                >
                                  {t ? turnoTexto(t) : isAdmin ? '+' : '—'}
                                </button>
                              </td>
                            );
                          })}
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-gray-900">{fmtHoras(total)}</td>
                        </tr>
                      );
                    }),
                  ];
                })}
              </tbody>
            </table>
          </div>
          {isAdmin && <p className="text-sm text-gray-500 mt-3">Toca una casilla para asignar el turno o el descanso.</p>}
        </>
      )}

      {editing && (
        <TurnoModal
          emp={editing.emp}
          dia={editing.dia}
          date={addDays(monday, editing.dia)}
          actual={turnos[editing.emp.id]?.[editing.dia]}
          onClose={() => setEditing(null)}
          onSave={async (t, repetir) => {
            try {
              await setTurno(weekId, editing.emp.id, repetir ? [0, 1, 2, 3, 4, 5, 6] : [editing.dia], t, by);
              setEditing(null);
            } catch (e) {
              toast.error(authErrorMessage(e));
            }
          }}
        />
      )}
      {showEmpleados && <EmpleadosModal empleados={empleados} onClose={() => setShowEmpleados(false)} />}
    </div>
  );
}

function HoyTrabajan({ activos, turnos, areas }: { activos: Empleado[]; turnos: Turnos; areas: Area[] }) {
  const i = todayIndex();
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-4">
      {AREAS.filter(a => areas.includes(a.id)).map(a => {
        const hoy = activos
          .filter(e => e.area === a.id)
          .map(e => ({ e, t: turnos[e.id]?.[i] }))
          .filter(x => turnoHoras(x.t) > 0)
          .sort((x, y) => ((x.t as { inicio: string }).inicio < (y.t as { inicio: string }).inicio ? -1 : 1));
        return (
          <div key={a.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
            <div className="flex items-center justify-between mb-2">
              <span className={`text-xs font-semibold rounded-full border px-2.5 py-0.5 ${a.color}`}>{a.label}</span>
              <span className="text-xs text-gray-500">Hoy · {hoy.length}</span>
            </div>
            {hoy.length ? (
              <ul className="text-sm space-y-1">
                {hoy.map(({ e, t }) => (
                  <li key={e.id} className="flex justify-between gap-2">
                    <span className="text-gray-900 truncate">{e.nombre}</span>
                    <span className="text-gray-500 tabular-nums whitespace-nowrap">{turnoTexto(t)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-400">Nadie asignado hoy</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function TurnoModal({
  emp,
  dia,
  date,
  actual,
  onClose,
  onSave,
}: {
  emp: Empleado;
  dia: number;
  date: Date;
  actual?: Turno;
  onClose: () => void;
  onSave: (t: Turno | null, repetirSemana: boolean) => Promise<void>;
}) {
  const cur = actual && !('libre' in actual) ? actual : null;
  const [inicio, setInicio] = useState(cur?.inicio ?? '08:00');
  const [fin, setFin] = useState(cur?.fin ?? '16:00');
  const [repetir, setRepetir] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (t: Turno | null) => {
    setBusy(true);
    await onSave(t, repetir);
    setBusy(false);
  };
  const horas = turnoHoras({ inicio, fin });

  return (
    <Modal title={`${emp.nombre} · ${DIAS[dia]} ${date.getDate()}`} onClose={onClose}>
      <p className="text-sm text-gray-500 -mt-2 mb-4">{areaLabel(emp.area)}</p>
      <div className="grid grid-cols-2 gap-2">
        {TURNOS_RAPIDOS.map(q => (
          <button
            key={q.label}
            type="button"
            disabled={busy}
            onClick={() => run({ inicio: q.inicio, fin: q.fin })}
            className="rounded-xl border border-gray-200 px-3 py-2.5 text-left hover:border-gray-400"
          >
            <div className="font-semibold text-gray-900 text-sm">{q.label}</div>
            <div className="text-xs text-gray-500">{turnoTexto(q)}</div>
          </button>
        ))}
      </div>

      <div className="mt-4 pt-4 border-t border-gray-100">
        <p className="text-sm font-semibold text-gray-700 mb-2">Otro horario</p>
        <div className="flex items-end gap-2">
          <label className="text-sm flex-1">
            Entra
            <input type="time" className={inputCls} value={inicio} onChange={e => setInicio(e.target.value)} />
          </label>
          <label className="text-sm flex-1">
            Sale
            <input type="time" className={inputCls} value={fin} onChange={e => setFin(e.target.value)} />
          </label>
          <button type="button" className={btnPrimary} disabled={busy || !inicio || !fin} onClick={() => run({ inicio, fin })}>
            Guardar · {fmtHoras(horas)}
          </button>
        </div>
      </div>

      <label className="mt-4 flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={repetir} onChange={e => setRepetir(e.target.checked)} className="w-4 h-4" />
        Aplicar a toda la semana
      </label>

      <div className="mt-4 pt-4 border-t border-gray-100 flex gap-2">
        <button type="button" className={`${btnSecondary} flex-1`} disabled={busy} onClick={() => run({ libre: true })}>
          Descanso
        </button>
        {actual && (
          <button type="button" className={`${btnSecondary} flex-1`} disabled={busy} onClick={() => run(null)}>
            Quitar turno
          </button>
        )}
      </div>
    </Modal>
  );
}

function EmpleadosModal({ empleados, onClose }: { empleados: Empleado[]; onClose: () => void }) {
  const blank = { nombre: '', area: 'domiciliarios' as Area, telefono: '', activo: true };
  const [form, setForm] = useState<Omit<Empleado, 'id'> & { id?: string }>(blank);
  const [busy, setBusy] = useState(false);
  const grouped = useMemo(() => AREAS.map(a => ({ ...a, rows: empleados.filter(e => e.area === a.id) })), [empleados]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nombre.trim()) return;
    setBusy(true);
    // Se limpia el formulario de una vez para poder seguir escribiendo el siguiente
    const data = form;
    setForm({ ...blank, area: form.area });
    try {
      await saveEmpleado(data);
      toast.success(data.id ? 'Empleado actualizado' : 'Empleado agregado');
    } catch (err) {
      setForm(data);
      toast.error(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Empleados" onClose={onClose} wide>
      <form onSubmit={submit} className="rounded-xl bg-gray-50 p-4 grid gap-3 sm:grid-cols-2">
        <label className="text-sm sm:col-span-2">
          Nombre
          <input className={inputCls} value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} required />
        </label>
        <label className="text-sm">
          Área
          <select className={inputCls} value={form.area} onChange={e => setForm({ ...form, area: e.target.value as Area })}>
            {AREAS.map(a => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Celular (opcional)
          <input className={inputCls} value={form.telefono} inputMode="tel" onChange={e => setForm({ ...form, telefono: e.target.value })} />
        </label>
        {form.id && (
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" className="w-4 h-4" checked={form.activo} onChange={e => setForm({ ...form, activo: e.target.checked })} />
            Activo (si lo desmarcas, deja de salir en el horario)
          </label>
        )}
        <div className="flex gap-2 sm:col-span-2">
          <button type="submit" className={btnPrimary} disabled={busy || !form.nombre.trim()}>
            {form.id ? 'Guardar cambios' : (
              <>
                <Plus className="w-4 h-4" /> Agregar empleado
              </>
            )}
          </button>
          {form.id && (
            <button type="button" className={btnSecondary} onClick={() => setForm(blank)}>
              Cancelar
            </button>
          )}
        </div>
      </form>

      <div className="mt-5 space-y-4">
        {grouped.map(g => (
          <div key={g.id}>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1.5">
              {g.label} ({g.rows.length})
            </p>
            {g.rows.length === 0 ? (
              <p className="text-sm text-gray-400">Sin empleados</p>
            ) : (
              <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100">
                {g.rows.map(e => (
                  <li key={e.id} className="flex items-center justify-between px-3 py-2">
                    <span className={e.activo ? 'text-gray-900' : 'text-gray-400 line-through'}>
                      {e.nombre}
                      {e.telefono && <span className="text-gray-400 text-sm"> · {e.telefono}</span>}
                    </span>
                    <button
                      type="button"
                      onClick={() => setForm({ id: e.id, nombre: e.nombre, area: e.area, telefono: e.telefono ?? '', activo: e.activo })}
                      className="p-2 rounded-lg hover:bg-gray-100 text-gray-500"
                      aria-label={`Editar ${e.nombre}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </Modal>
  );
}
