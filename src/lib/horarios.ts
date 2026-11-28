import { useEffect, useState } from 'react';
import { addDoc, collection, deleteField, doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';

// Horarios del personal: empleados por área y turnos por semana.
//   empleados/{id}          → { nombre, area, telefono?, activo }
//   horarios/{YYYY-MM-DD}   → semana que empieza ese lunes: { turnos: { [empleadoId]: { [dia 0-6]: Turno } } }

export const AREAS = [
  { id: 'domiciliarios', label: 'Domiciliarios', color: 'bg-sky-100 text-sky-800 border-sky-200' },
  { id: 'meseros', label: 'Meseros', color: 'bg-violet-100 text-violet-800 border-violet-200' },
  { id: 'cocina', label: 'Cocina', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  { id: 'polleros', label: 'Polleros', color: 'bg-amber-100 text-amber-800 border-amber-200' },
] as const;
export type Area = (typeof AREAS)[number]['id'];
export const areaLabel = (a: Area) => AREAS.find(x => x.id === a)?.label ?? a;

export interface Empleado {
  id: string;
  nombre: string;
  area: Area;
  telefono?: string;
  activo: boolean;
}

/** Un turno del día; `libre` = descanso */
export type Turno = { inicio: string; fin: string } | { libre: true };
export type Turnos = Record<string, Record<string, Turno>>;

/** Lunes a domingo (índice 0 = lunes) */
export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export const TURNOS_RAPIDOS: { label: string; inicio: string; fin: string }[] = [
  { label: 'Mañana', inicio: '06:00', fin: '14:00' },
  { label: 'Almuerzo', inicio: '10:00', fin: '16:00' },
  { label: 'Tarde', inicio: '14:00', fin: '22:00' },
  { label: 'Completo', inicio: '08:00', fin: '20:00' },
];

// ---------- Fechas (semana de lunes a domingo, hora local) ----------

const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export function mondayOf(d = new Date()) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
/** Índice del día de hoy en la semana (0 = lunes) */
export const todayIndex = (d = new Date()) => (d.getDay() + 6) % 7;

export function weekLabel(monday: Date) {
  const sunday = addDays(monday, 6);
  const f = (d: Date, withMonth: boolean) =>
    d.toLocaleDateString('es-CO', { day: 'numeric', ...(withMonth ? { month: 'short' } : {}) });
  return `${f(monday, monday.getMonth() !== sunday.getMonth())} al ${f(sunday, true)} ${sunday.getFullYear()}`;
}

// ---------- Horas ----------

const toMin = (hm: string) => {
  const [h, m] = hm.split(':').map(Number);
  return h * 60 + (m || 0);
};
/** Horas de un turno (si termina después de medianoche, cuenta hasta el día siguiente) */
export function turnoHoras(t?: Turno) {
  if (!t || 'libre' in t) return 0;
  let mins = toMin(t.fin) - toMin(t.inicio);
  if (mins <= 0) mins += 24 * 60;
  return mins / 60;
}
export const horaCorta = (hm: string) => {
  const [h, m] = hm.split(':').map(Number);
  const suf = h < 12 ? 'am' : 'pm';
  const h12 = h % 12 || 12;
  return m ? `${h12}:${pad(m)}${suf}` : `${h12}${suf}`;
};
export const turnoTexto = (t?: Turno) => (!t ? '' : 'libre' in t ? 'Descanso' : `${horaCorta(t.inicio)} – ${horaCorta(t.fin)}`);
export const fmtHoras = (h: number) => (Number.isInteger(h) ? `${h} h` : `${h.toFixed(1).replace('.', ',')} h`);

// ---------- Firestore ----------

export function useEmpleados() {
  const [rows, setRows] = useState<Empleado[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(
    () =>
      onSnapshot(
        collection(db, 'empleados'),
        s => {
          setRows(
            s.docs
              .map(d => ({ id: d.id, ...d.data() }) as Empleado)
              .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
          );
          setLoading(false);
        },
        err => {
          console.error('empleados', err);
          setLoading(false);
        },
      ),
    [],
  );
  return { empleados: rows, loading };
}

export function useSemana(weekId: string) {
  const [turnos, setTurnos] = useState<Turnos>({});
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setLoaded(false);
    return onSnapshot(
      doc(db, 'horarios', weekId),
      s => {
        setTurnos((s.exists() ? s.data().turnos : null) ?? {});
        setLoaded(true);
      },
      err => {
        console.error('horarios', err);
        setLoaded(true);
      },
    );
  }, [weekId]);
  return { turnos, loaded };
}

export async function saveEmpleado(e: Omit<Empleado, 'id'> & { id?: string }) {
  const data = {
    nombre: e.nombre.trim(),
    area: e.area,
    activo: e.activo,
    ...(e.telefono?.trim() ? { telefono: e.telefono.trim() } : { telefono: '' }),
  };
  if (e.id) await updateDoc(doc(db, 'empleados', e.id), data);
  else await addDoc(collection(db, 'empleados'), { ...data, createdAt: serverTimestamp() });
}

/** Guarda (o borra, con `null`) el turno de un empleado en uno o varios días */
export async function setTurno(weekId: string, empleadoId: string, dias: number[], turno: Turno | null, by: string) {
  const porDia = Object.fromEntries(dias.map(d => [d, turno ?? deleteMarker()]));
  await setDoc(doc(db, 'horarios', weekId), { turnos: { [empleadoId]: porDia }, updatedAt: serverTimestamp(), updatedBy: by }, { merge: true });
}

/** Reemplaza todos los turnos de la semana (copiar semana anterior, limpiar) */
export async function replaceSemana(weekId: string, turnos: Turnos, by: string) {
  await setDoc(doc(db, 'horarios', weekId), { turnos, updatedAt: serverTimestamp(), updatedBy: by });
}

const deleteMarker = () => deleteField() as unknown as Turno;
