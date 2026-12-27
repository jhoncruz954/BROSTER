import { Download } from 'lucide-react';
import { useState } from 'react';
import { CreditNote, Order, Purchase } from '../types/pos';
import { formatCurrency } from '../utils/posLogic';
import {
  availableYears,
  buildReport,
  Granularity,
  localIsoDate,
  movementsOfDay,
  purchaseMovements,
  ReportRow,
  salesMovements,
} from '../utils/reports';
import { downloadXlsx } from '../utils/xlsx';
import { CustomDatePicker } from './ui/CustomDatePicker';

export type ReportKind = 'ventas' | 'compras' | 'comparativo';

interface ReportsViewProps {
  kind: ReportKind;
  orders: Order[];
  creditNotes: CreditNote[];
  purchases: Purchase[];
}

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];
const TITLES: Record<ReportKind, string> = {
  ventas: 'Reporte de ventas',
  compras: 'Reporte de compras',
  comparativo: 'Comparativo: ventas vs. compras',
};
const SALES_COLOR = '#15803D';
const PURCHASES_COLOR = '#C2410C';

interface Series {
  name: string;
  color: string;
  rows: ReportRow[];
}

const sum = (rows: ReportRow[]) => rows.reduce((acc, r) => acc + r.total, 0);

function BarChart({ series }: { series: Series[] }) {
  const max = Math.max(1, ...series.flatMap((s) => s.rows.map((r) => r.total)));
  return (
    <div className="bg-white border border-[#E5E2DC] rounded-2xl p-4">
      <div className="flex flex-wrap justify-between gap-2 text-xs text-[#57534E] mb-3">
        <span>Máximo: {formatCurrency(max)}</span>
        <span className="flex gap-4">
          {series.map((s) => (
            <span key={s.name} className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm" style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </span>
      </div>
      <div className="overflow-x-auto">
        <div className="flex items-end gap-1.5 min-w-full">
          {series[0].rows.map((row, i) => (
            <div key={row.key} className="flex-1 min-w-8 flex flex-col items-center gap-1">
              <div className="h-56 w-full flex items-end justify-center gap-0.5 border-b border-[#D6D3CD]">
                {series.map((s) => (
                  <div
                    key={s.name}
                    className="flex-1 max-w-8 rounded-t"
                    style={{ height: `${(Math.max(0, s.rows[i].total) / max) * 100}%`, background: s.color }}
                    title={`${s.name} ${row.label}: ${formatCurrency(s.rows[i].total)}`}
                  />
                ))}
              </div>
              <span className="text-[10px] text-[#57534E] whitespace-nowrap">
                {row.label.split(' ')[0]}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ReportsView({ kind, orders, creditNotes, purchases }: ReportsViewProps) {
  const now = new Date();
  const [granularity, setGranularity] = useState<Granularity | 'fecha'>('dia');
  const [date, setDate] = useState(() => localIsoDate(new Date()));
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());

  const sales = salesMovements(orders, creditNotes);
  const buys = purchaseMovements(purchases);
  const years = availableYears([...sales, ...buys], now.getFullYear());
  const salesOfDay = movementsOfDay(sales, date);
  const buysOfDay = movementsOfDay(buys, date);
  const rowsFor = (movements: typeof sales, ofDay: typeof sales): ReportRow[] =>
    granularity === 'fecha'
      ? [
          {
            key: date,
            label: date.split('-').reverse().join('/'),
            total: Math.round(ofDay.reduce((acc, m) => acc + m.amount, 0) * 100) / 100,
            count: ofDay.reduce((acc, m) => acc + m.count, 0),
          },
        ]
      : buildReport(movements, granularity, year, month, years);
  const salesRows = rowsFor(sales, salesOfDay);
  const buyRows = rowsFor(buys, buysOfDay);
  const dayDetail = [
    ...(kind !== 'compras' ? salesOfDay.map((m) => ({ ...m, type: 'Venta' })) : []),
    ...(kind !== 'ventas' ? buysOfDay.map((m) => ({ ...m, type: 'Compra' })) : []),
  ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const salesSeries = { name: 'Ventas', color: SALES_COLOR, rows: salesRows };
  const buySeries = { name: 'Compras', color: PURCHASES_COLOR, rows: buyRows };
  const series =
    kind === 'ventas' ? [salesSeries] : kind === 'compras' ? [buySeries] : [salesSeries, buySeries];

  const main = series[0].rows;
  const total = sum(main);
  const count = main.reduce((acc, r) => acc + r.count, 0);
  const cards =
    kind === 'comparativo'
      ? [
          ['Ventas', formatCurrency(sum(salesRows))],
          ['Compras', formatCurrency(sum(buyRows))],
          ['Diferencia (ventas - compras)', formatCurrency(sum(salesRows) - sum(buyRows))],
        ]
      : [
          [kind === 'ventas' ? 'Total vendido' : 'Total comprado', formatCurrency(total)],
          [kind === 'ventas' ? 'N.º de ventas' : 'N.º de compras', String(count)],
          [kind === 'ventas' ? 'Venta promedio' : 'Compra promedio', formatCurrency(count ? total / count : 0)],
        ];

  // En la tabla solo van los periodos con movimientos.
  const tableIndexes = main
    .map((_, i) => i)
    .filter((i) => series.some((s) => s.rows[i].count > 0 || s.rows[i].total !== 0));

  const exportExcel = () => {
    const money = (n: number) => Math.round(n * 100) / 100;
    const isComparison = kind === 'comparativo';
    const summary = [
      ['Periodo', ...series.map((s) => s.name), isComparison ? 'Diferencia' : 'Cantidad'],
      ...tableIndexes.map((i) => [
        main[i].label,
        ...series.map((s) => money(s.rows[i].total)),
        isComparison ? money(salesRows[i].total - buyRows[i].total) : main[i].count,
      ]),
      [
        'TOTAL',
        ...series.map((s) => money(sum(s.rows))),
        isComparison ? money(sum(salesRows) - sum(buyRows)) : count,
      ],
    ];

    const inPeriod = (iso: string) => {
      const d = new Date(iso);
      if (granularity === 'fecha') return localIsoDate(d) === date;
      if (granularity === 'anio') return true;
      return d.getFullYear() === year && (granularity === 'mes' || d.getMonth() === month);
    };
    const detail = [
      ...(kind !== 'compras' ? sales.map((m) => ({ ...m, type: 'Venta' })) : []),
      ...(kind !== 'ventas' ? buys.map((m) => ({ ...m, type: 'Compra' })) : []),
    ]
      .filter((m) => inPeriod(m.date))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .map((m) => {
        const d = new Date(m.date);
        return [
          d.toLocaleDateString('es-EC'),
          d.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' }),
          m.type,
          m.detail ?? '',
          money(m.amount),
        ];
      });

    const period =
      granularity === 'fecha'
        ? date
        : granularity === 'dia'
          ? `${year}-${String(month + 1).padStart(2, '0')}`
          : granularity === 'mes'
            ? String(year)
            : 'por-anio';
    downloadXlsx(`reporte-${kind}-${period}.xlsx`, [
      { name: 'Resumen', rows: summary },
      { name: 'Detalle', rows: [['Fecha', 'Hora', 'Tipo', 'Comprobante', 'Total'], ...detail] },
    ]);
  };

  const select = 'px-3 py-1.5 text-sm bg-white border border-[#D6D3CD] rounded-lg';

  return (
    <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#18181B]">{TITLES[kind]}</h1>
        <div className="flex flex-wrap gap-2">
          {(['fecha', 'dia', 'mes', 'anio'] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGranularity(g)}
              aria-pressed={granularity === g}
              className={`px-3 py-1.5 text-sm font-semibold rounded-lg cursor-pointer ${
                granularity === g ? 'bg-[#C2410C] text-white' : 'bg-[#F1EFEA] text-[#18181B]'
              }`}
            >
              {g === 'fecha' ? 'Seleccionar fecha' : g === 'dia' ? 'Por día' : g === 'mes' ? 'Por mes' : 'Por año'}
            </button>
          ))}
          {granularity === 'fecha' && (
            <CustomDatePicker ariaLabel="Día a consultar" value={date} onChange={setDate} className="w-44" />
          )}
          {granularity === 'dia' && (
            <select aria-label="Mes" value={month} onChange={(e) => setMonth(Number(e.target.value))} className={select}>
              {MONTH_NAMES.map((name, i) => (
                <option key={name} value={i}>{name}</option>
              ))}
            </select>
          )}
          {(granularity === 'dia' || granularity === 'mes') && (
            <select aria-label="Año" value={year} onChange={(e) => setYear(Number(e.target.value))} className={select}>
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={exportExcel}
            disabled={tableIndexes.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-40 rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Exportar a Excel
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {cards.map(([label, value]) => (
          <div key={label} className="bg-white border border-[#E5E2DC] rounded-2xl p-4">
            <p className="text-xs text-[#57534E]">{label}</p>
            <p className="text-2xl font-bold tabular-nums text-[#18181B]">{value}</p>
          </div>
        ))}
      </div>

      <BarChart series={series} />

      {granularity === 'fecha' && (
        <div className="bg-white border border-[#E5E2DC] rounded-2xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F1EFEA] text-left">
              <tr>
                <th className="px-4 py-2">Hora</th>
                <th className="px-4 py-2">Tipo</th>
                <th className="px-4 py-2">Comprobante</th>
                <th className="px-4 py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFEA]">
              {dayDetail.map((m, i) => (
                <tr key={i}>
                  <td className="px-4 py-2 tabular-nums">
                    {new Date(m.date).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' })}
                  </td>
                  <td className="px-4 py-2">{m.type}</td>
                  <td className="px-4 py-2">{m.detail}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatCurrency(m.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {dayDetail.length === 0 && (
            <p className="p-6 text-center text-sm text-[#57534E]">No hay movimientos en este día.</p>
          )}
        </div>
      )}

      {granularity !== 'fecha' && (
      <div className="bg-white border border-[#E5E2DC] rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-[#F1EFEA] text-left">
            <tr>
              <th className="px-4 py-2">Periodo</th>
              {series.map((s) => (
                <th key={s.name} className="px-4 py-2 text-right">{s.name}</th>
              ))}
              <th className="px-4 py-2 text-right">{kind === 'comparativo' ? 'Diferencia' : 'Cantidad'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1EFEA] tabular-nums">
            {tableIndexes.map((i) => (
              <tr key={main[i].key}>
                <td className="px-4 py-2">{main[i].label}</td>
                {series.map((s) => (
                  <td key={s.name} className="px-4 py-2 text-right">{formatCurrency(s.rows[i].total)}</td>
                ))}
                <td className="px-4 py-2 text-right">
                  {kind === 'comparativo'
                    ? formatCurrency(salesRows[i].total - buyRows[i].total)
                    : main[i].count}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {tableIndexes.length === 0 && (
          <p className="p-6 text-center text-sm text-[#57534E]">No hay movimientos en este periodo.</p>
        )}
      </div>
      )}
    </main>
  );
}
