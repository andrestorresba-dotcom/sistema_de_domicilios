import { useEffect, useMemo, useState } from 'react';
import { useOrders } from '../lib/hooks';
import { orderStore, Order, getFormattedTime, getFormattedDate, getDateFromTimestamp } from '../lib/orderStore';
import { FileText, Search, Download } from 'lucide-react';
import { MonthPicker, selLabel, type MonthSel } from './reports/MonthPicker';

const PAGE = 100;
const pad2 = (n: number) => String(n).padStart(2, '0');

export function OrdersReport() {
  const orders = useOrders();
  const [filter, setFilter] = useState<'today' | 'month' | 'pick'>('today');
  const [sel, setSel] = useState<MonthSel>(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth(), day: null };
  });
  const [visible, setVisible] = useState(PAGE);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [paymentUpdating, setPaymentUpdating] = useState(false);

  // Fecha de cada pedido calculada una sola vez (antes se recalculaba en cada filtro y en cada conteo)
  const dated = useMemo(() => orders.map(o => ({ o, t: getDateFromTimestamp(o.createdAt) })), [orders]);

  // Pedidos por mes ("YYYY-MM") y por día ("YYYY-MM-DD") para el calendario y los botones
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const { t } of dated) {
      const mk = `${t.getFullYear()}-${pad2(t.getMonth() + 1)}`;
      const dk = `${mk}-${pad2(t.getDate())}`;
      m.set(mk, (m.get(mk) ?? 0) + 1);
      m.set(dk, (m.get(dk) ?? 0) + 1);
    }
    return m;
  }, [dated]);

  const now = new Date();
  const todayKey = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const monthKey = todayKey.slice(0, 7);

  const filteredOrders = useMemo(() => {
    let from: Date;
    let to: Date;
    if (filter === 'today') {
      from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      to = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    } else if (filter === 'month') {
      from = new Date(now.getFullYear(), now.getMonth(), 1);
      to = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    } else if (sel.day) {
      from = new Date(sel.year, sel.month, sel.day);
      to = new Date(sel.year, sel.month, sel.day + 1);
    } else {
      from = new Date(sel.year, sel.month, 1);
      to = new Date(sel.year, sel.month + 1, 1);
    }

    let rows = dated.filter(({ t }) => t >= from && t < to);

    const q = searchTerm.trim().toLowerCase();
    if (q) {
      rows = rows.filter(
        ({ o }) =>
          (o.customerName ?? '').toLowerCase().includes(q) ||
          String(o.phone ?? '').includes(q) ||
          String(o.orderNumber ?? o.id).toLowerCase().includes(q),
      );
    }

    return rows.sort((a, b) => b.t.getTime() - a.t.getTime()).map(r => r.o);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dated, filter, sel, searchTerm, todayKey]);

  // Al cambiar de filtro se vuelve a mostrar solo la primera página
  useEffect(() => setVisible(PAGE), [filter, sel, searchTerm]);
  const shown = filteredOrders.slice(0, visible);

  const getStatusLabel = (status: Order['status']) => {
    const labels: Record<string, string> = {
      'pending': 'Pendiente',
      'preparing': 'En Preparación',
      'in-route': 'En Ruta',
      'delivered': 'Entregado'
    };
    return labels[status] ?? status;
  };

  const getStatusColor = (status: Order['status']) => {
    const colors: Record<string, string> = {
      'pending': 'bg-gray-100 text-gray-800',
      'preparing': 'bg-blue-100 text-blue-800',
      'in-route': 'bg-amber-100 text-amber-800',
      'delivered': 'bg-green-100 text-green-800'
    };
    return colors[status] ?? 'bg-gray-100 text-gray-800';
  };

  const exportToCSV = () => {
    const headers = ['#', 'Fecha', 'Cliente', 'Teléfono', 'Dirección', 'Zona', 'Productos', 'Subtotal', 'Domicilio', 'Total', 'Pago', 'Estado', 'Domiciliario', 'Entregado'];
    const rows = filteredOrders.map(order => [
      order.orderNumber ?? order.id,
      getFormattedDate(order.createdAt) + ' ' + getFormattedTime(order.createdAt),
      order.customerName,
      order.phone,
      order.address,
      order.zone || 'N/A',
      (order.items ?? []).map(i => `${i.name} (${i.quantity})`).join('; '),
      order.total - (order.deliveryFee ?? 0),
      order.deliveryFee ?? 0,
      order.total,
      order.paymentMethod === 'cash' ? 'Efectivo' : 'Transferencia',
      getStatusLabel(order.status),
      order.deliveryPerson || 'N/A',
      order.deliveredAt ? getDateFromTimestamp(order.deliveredAt).toLocaleString('es-CO') : 'N/A'
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    const periodo = filter === 'today' ? todayKey : filter === 'month' ? monthKey : sel.day ? `${sel.year}-${pad2(sel.month + 1)}-${pad2(sel.day)}` : `${sel.year}-${pad2(sel.month + 1)}`;
    link.download = `pedidos_${periodo}.csv`;
    link.click();
  };

  const totalSales = filteredOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const totalDeliveryFees = filteredOrders.reduce((sum, o) => sum + (Number(o.deliveryFee) || 0), 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="mb-6">
        <h2 className="font-bold text-gray-900">Desglose Detallado de Pedidos</h2>
        <p className="text-sm text-gray-600">
          {filter === 'pick' ? `Pedidos de ${selLabel(sel)}` : 'Historial completo con toda la información'}
        </p>
      </div>

      {/* Filters and Actions */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 mb-6">
        <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
          {/* Filter Buttons */}
          <div className="flex flex-wrap gap-2 items-center">
            <button
              onClick={() => setFilter('today')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                filter === 'today'
                  ? 'bg-amber-400 text-gray-900'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Hoy ({counts.get(todayKey) ?? 0})
            </button>
            <button
              onClick={() => setFilter('month')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                filter === 'month'
                  ? 'bg-amber-400 text-gray-900'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Este Mes ({counts.get(monthKey) ?? 0})
            </button>
            {filter === 'pick' ? (
              <MonthPicker value={sel} onChange={setSel} counts={counts} />
            ) : (
              <button
                onClick={() => setFilter('pick')}
                className="px-4 py-2 rounded-lg text-sm font-medium transition-colors bg-gray-100 text-gray-700 hover:bg-gray-200"
              >
                Por mes ({orders.length})
              </button>
            )}
          </div>

          {/* Search */}
          <div className="flex gap-2 flex-1 max-w-md">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Buscar por nombre, teléfono o #pedido..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-400 focus:border-transparent text-sm"
              />
            </div>
            <button
              onClick={exportToCSV}
              className="flex items-center gap-2 px-4 py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg transition-colors text-sm"
            >
              <Download className="w-4 h-4" />
              Exportar
            </button>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-purple-50 border border-purple-200 rounded-xl p-4">
         <div className="text-sm text-purple-700 mb-1">
         Valor Domicilios
           </div>
          <div className="text-2xl font-bold text-purple-900">
        ${totalDeliveryFees.toLocaleString('es-CO')}
       </div>
      </div>
        <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg shadow-lg p-4 text-white">
          <p className="text-sm opacity-90 mb-1">Total Pedidos</p>
          <p className="text-2xl font-bold">{filteredOrders.length}</p>
        </div>
        <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-lg shadow-lg p-4 text-white">
          <p className="text-sm opacity-90 mb-1">Total Ventas</p>
          <p className="text-2xl font-bold">${totalSales.toLocaleString('es-CO')}</p>
        </div>
        <div className="bg-gradient-to-br from-amber-400 to-amber-500 rounded-lg shadow-lg p-4 text-white">
          <p className="text-sm opacity-90 mb-1">Total Domicilios</p>
          <p className="text-2xl font-bold">${totalDeliveryFees.toLocaleString('es-CO')}</p>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">#</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Fecha/Hora</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Cliente</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Teléfono</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Dirección</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Zona</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Productos</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-700 uppercase tracking-wider">Total</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Pago</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Estado</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Domiciliario</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-8 text-center text-gray-400">
                    <FileText className="w-12 h-12 mx-auto mb-2 opacity-50" />
                    <p>No hay pedidos para mostrar</p>
                  </td>
                </tr>
              ) : (
                shown.map((order) => (
                  <tr key={order.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                        #{order.orderNumber ?? order.id}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-900">
                      <div className="flex flex-col">
                        <span className="font-medium">{getDateFromTimestamp(order.createdAt).toLocaleDateString('es-CO')}</span>
                        <span className="text-xs text-gray-500">{getFormattedTime(order.createdAt)}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm font-medium text-gray-900">{order.customerName}</td>
                    <td className="px-4 py-3 text-sm text-gray-600">{order.phone}</td>
                    <td className="px-4 py-3 text-sm text-gray-600 max-w-xs truncate" title={order.address}>
                      {order.address}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">{order.zone || 'N/A'}</td>
                    <td className="px-4 py-3">
                      <div className="text-sm text-gray-900">
                        {(order.items ?? []).map((item, idx) => (
                          <div key={idx} className="flex justify-between gap-2">
                            <span className="text-xs">{item.name}</span>
                            <span className="text-xs text-gray-500">x{item.quantity}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold text-gray-900 text-right">
                      ${(Number(order.total) || 0).toLocaleString('es-CO')}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-2">
                        <span className="text-xs text-gray-600">
                          {order.paymentMethod === 'cash' ? 'Efectivo' : 'Transferencia'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingPaymentId(editingPaymentId === order.id ? null : order.id)}
                          className="text-xs text-amber-600 hover:text-amber-800 font-semibold"
                        >
                          Editar
                        </button>
                        {editingPaymentId === order.id && (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={paymentUpdating}
                              onClick={async () => {
                                if (order.paymentMethod !== 'cash') {
                                  setPaymentUpdating(true);
                                  await orderStore.updatePaymentMethod(order.id, 'cash');
                                  setEditingPaymentId(null);
                                  setPaymentUpdating(false);
                                }
                              }}
                              className={`text-[11px] px-2 py-1 rounded-full border ${order.paymentMethod === 'cash' ? 'border-amber-600 bg-amber-50 text-amber-900' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-100'}`}
                            >
                              Efectivo
                            </button>
                            <button
                              type="button"
                              disabled={paymentUpdating}
                              onClick={async () => {
                                if (order.paymentMethod !== 'transfer') {
                                  setPaymentUpdating(true);
                                  await orderStore.updatePaymentMethod(order.id, 'transfer');
                                  setEditingPaymentId(null);
                                  setPaymentUpdating(false);
                                }
                              }}
                              className={`text-[11px] px-2 py-1 rounded-full border ${order.paymentMethod === 'transfer' ? 'border-amber-600 bg-amber-50 text-amber-900' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-100'}`}
                            >
                              Transferencia
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(order.status)}`}>
                        {getStatusLabel(order.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {order.deliveryPerson || '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {filteredOrders.length > shown.length && (
        <div className="mt-3 flex items-center justify-center gap-3 text-sm text-gray-600">
          <span>
            Mostrando {shown.length} de {filteredOrders.length}
          </span>
          <button
            type="button"
            onClick={() => setVisible(v => v + PAGE)}
            className="px-4 py-2 rounded-lg bg-gray-900 text-white font-medium"
          >
            Mostrar {Math.min(PAGE, filteredOrders.length - shown.length)} más
          </button>
        </div>
      )}

      {/* Footer Summary */}
      {filteredOrders.length > 0 && (
        <div className="mt-4 bg-gray-50 rounded-lg p-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-gray-600">Subtotal Productos</p>
              <p className="font-semibold text-gray-900">${(totalSales - totalDeliveryFees).toLocaleString('es-CO')}</p>
            </div>
            <div>
              <p className="text-gray-600">Subtotal Domicilios</p>
              <p className="font-semibold text-gray-900">${totalDeliveryFees.toLocaleString('es-CO')}</p>
            </div>
            <div>
              <p className="text-gray-600">Total General</p>
              <p className="font-semibold text-amber-600 text-lg">${totalSales.toLocaleString('es-CO')}</p>
            </div>
            <div>
              <p className="text-gray-600">Ticket Promedio</p>
              <p className="font-semibold text-gray-900">
                ${filteredOrders.length > 0 ? Math.round(totalSales / filteredOrders.length).toLocaleString('es-CO') : '0'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
