import { CreditNote, Order, Purchase } from '../types/pos';

export type Granularity = 'dia' | 'mes' | 'anio';

export interface Movement {
  date: string;
  amount: number;
  /** 1 si cuenta como comprobante, 0 si es un ajuste (nota de crédito parcial). */
  count: number;
  /** Comprobante y cliente o proveedor, para el detalle del día. */
  detail?: string;
}

export interface ReportRow {
  key: string;
  label: string;
  total: number;
  count: number;
}

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const round = (n: number) => Math.round(n * 100) / 100;

/** Ventas netas: sin anuladas y restando las notas de crédito parciales autorizadas. */
export function salesMovements(orders: Order[], creditNotes: CreditNote[]): Movement[] {
  const active = orders.filter((o) => o.status !== 'cancelado');
  const activeIds = new Set(active.map((o) => o.id));
  return [
    ...active.map((o) => ({
      date: o.createdAt,
      amount: o.total,
      count: 1,
      detail: `${o.invoiceNumber || `#${o.folio}`} · ${o.customerName}`,
    })),
    ...creditNotes
      .filter((n) => n.sriStatus === 'autorizada' && activeIds.has(n.affectedOrderId))
      .map((n) => ({
        date: n.createdAt,
        amount: -n.total,
        count: 0,
        detail: `Nota de crédito ${n.creditNoteNumber} · ${n.customerName}`,
      })),
  ];
}

export function purchaseMovements(purchases: Purchase[]): Movement[] {
  return purchases
    .filter((p) => p.status === 'registrada')
    .map((p) => ({
      date: p.createdAt,
      amount: p.total,
      count: 1,
      detail: `${p.invoiceNumber} · ${p.supplierName}`,
    }));
}

export function availableYears(movements: Movement[], currentYear: number): number[] {
  const years = new Set(movements.map((m) => new Date(m.date).getFullYear()).filter(Number.isFinite));
  years.add(currentYear);
  return [...years].sort((a, b) => a - b);
}

/**
 * Agrupa en hora local. 'dia': días del mes (month 0-11) de `year`;
 * 'mes': meses de `year`; 'anio': los años indicados.
 */
export function buildReport(
  movements: Movement[],
  granularity: Granularity,
  year: number,
  month: number,
  years: number[]
): ReportRow[] {
  const row = (key: number, label: string): ReportRow => ({ key: String(key), label, total: 0, count: 0 });
  const rows =
    granularity === 'dia'
      ? Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) =>
          row(i + 1, `${i + 1} ${MONTHS[month]}`)
        )
      : granularity === 'mes'
        ? MONTHS.map((label, i) => row(i, label))
        : years.map((y) => row(y, String(y)));
  const byKey = new Map(rows.map((r) => [r.key, r]));

  movements.forEach((m) => {
    const d = new Date(m.date);
    if (granularity !== 'anio' && d.getFullYear() !== year) return;
    if (granularity === 'dia' && d.getMonth() !== month) return;
    const key =
      granularity === 'dia' ? d.getDate() : granularity === 'mes' ? d.getMonth() : d.getFullYear();
    const target = byKey.get(String(key));
    if (!target) return;
    target.total = round(target.total + m.amount);
    target.count += m.count;
  });
  return rows;
}

/** Fecha local en formato YYYY-MM-DD. */
export function localIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Movimientos de un día (YYYY-MM-DD, hora local), del más antiguo al más reciente. */
export function movementsOfDay(movements: Movement[], isoDate: string): Movement[] {
  return movements
    .filter((m) => localIsoDate(new Date(m.date)) === isoDate)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
}
