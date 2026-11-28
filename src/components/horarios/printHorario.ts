import { AREAS, DIAS_CORTOS, addDays, fmtHoras, turnoHoras, turnoTexto, weekLabel, type Area, type Empleado, type Turnos } from '../../lib/horarios';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Hoja horizontal con el horario de la semana para pegar en la cocina */
export function printHorario(monday: Date, empleados: Empleado[], turnos: Turnos, filtro: 'todos' | Area) {
  const w = window.open('', '_blank');
  if (!w) return false;
  const areas = AREAS.filter(a => filtro === 'todos' || a.id === filtro);
  const head = DIAS_CORTOS.map((d, i) => `<th>${d} ${addDays(monday, i).getDate()}</th>`).join('');
  const body = areas
    .map(a => {
      const rows = empleados.filter(e => e.area === a.id);
      if (!rows.length) return '';
      return (
        `<tr class="area"><td colspan="9">${a.label}</td></tr>` +
        rows
          .map(e => {
            const s = turnos[e.id] ?? {};
            const total = DIAS_CORTOS.reduce((t, _, i) => t + turnoHoras(s[i]), 0);
            const cells = DIAS_CORTOS.map((_, i) => {
              const t = s[i];
              const cls = !t ? '' : 'libre' in t ? 'libre' : 'on';
              return `<td class="${cls}">${esc(turnoTexto(t))}</td>`;
            }).join('');
            return `<tr><td class="name">${esc(e.nombre)}</td>${cells}<td class="h">${fmtHoras(total)}</td></tr>`;
          })
          .join('')
      );
    })
    .join('');

  w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Horario ${weekLabel(monday)}</title>
<style>
  @page { size: letter landscape; margin: 10mm; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, sans-serif; color: #111; margin: 0; }
  header { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
  header img { height: 48px; }
  h1 { font-size: 18px; margin: 0; }
  p { margin: 0; color: #555; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th, td { border: 1px solid #ccc; padding: 5px 4px; text-align: center; }
  th { background: #f3f3f3; }
  td.name { text-align: left; font-weight: 600; white-space: nowrap; }
  td.on { background: #fff7e0; font-weight: 600; }
  td.libre { color: #888; }
  td.h { font-weight: 700; }
  tr.area td { background: #222; color: #fff; text-align: left; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; font-size: 10px; }
  .bar { padding: 8px 0; }
  @media print { .bar { display: none; } }
</style></head><body>
<div class="bar"><button onclick="print()">Imprimir</button></div>
<header><img src="/logo-ventilador.png" alt=""><div><h1>Horario del personal</h1><p>Semana del ${weekLabel(monday)}</p></div></header>
<table><thead><tr><th style="text-align:left">Empleado</th>${head}<th>Horas</th></tr></thead><tbody>${body}</tbody></table>
<script>window.onload = () => setTimeout(() => print(), 300)</script>
</body></html>`);
  w.document.close();
  return true;
}
