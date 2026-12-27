import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CreditNote, Order, Purchase } from '../types/pos';
import { buildReport, movementsOfDay, purchaseMovements, salesMovements } from './reports';

const at = (y: number, m: number, d: number) => new Date(y, m, d, 12).toISOString();

test('las ventas excluyen anuladas y restan notas de crédito autorizadas', () => {
  const orders = [
    { id: '1', total: 10, status: 'entregado', createdAt: at(2026, 0, 5) },
    { id: '2', total: 99, status: 'cancelado', createdAt: at(2026, 0, 5) },
  ] as Order[];
  const notes = [
    { affectedOrderId: '1', total: 3, sriStatus: 'autorizada', createdAt: at(2026, 0, 6) },
    { affectedOrderId: '2', total: 99, sriStatus: 'autorizada', createdAt: at(2026, 0, 6) },
  ] as CreditNote[];
  const rows = buildReport(salesMovements(orders, notes), 'mes', 2026, 0, [2026]);
  assert.equal(rows[0].total, 7);
  assert.equal(rows[0].count, 1);
});

test('las compras se agrupan por día y año sin las anuladas', () => {
  const list = [
    { total: 5.1, status: 'registrada', createdAt: at(2026, 1, 28) },
    { total: 0.2, status: 'registrada', createdAt: at(2026, 1, 28) },
    { total: 50, status: 'anulada', createdAt: at(2026, 1, 28) },
  ] as Purchase[];
  const days = buildReport(purchaseMovements(list), 'dia', 2026, 1, [2026]);
  assert.equal(days.length, 28);
  assert.equal(days[27].total, 5.3);
  assert.equal(buildReport(purchaseMovements(list), 'anio', 2026, 0, [2026])[0].total, 5.3);
});

test('el detalle de un día usa la fecha local y ordena por hora', () => {
  const list = [
    { date: new Date(2026, 2, 3, 23, 30).toISOString(), amount: 2, count: 1 },
    { date: new Date(2026, 2, 3, 0, 15).toISOString(), amount: 1, count: 1 },
    { date: new Date(2026, 2, 4, 0, 5).toISOString(), amount: 9, count: 1 },
  ];
  assert.deepEqual(movementsOfDay(list, '2026-03-03').map((m) => m.amount), [1, 2]);
});
