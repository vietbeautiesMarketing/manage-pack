import assert from 'node:assert/strict';
import { test } from 'node:test';
import { balances, bookedAt, monthly, outstanding, shortages, sum } from '../src/shared/calc.ts';
import { contractAlert, splitName } from '../src/client/format.ts';
import type { Action, Entry } from '../src/shared/types.ts';

let nextId = 1;
const e = (date: string, action: Action, qty: number, over: Partial<Entry> = {}): Entry => ({
  id: nextId++, date, action, qty, project_id: 1, place: '', type_id: 10,
  serial: '', person: '', ref: '', note: '', swap_id: null, ...over,
});

test('tồn = tồn đầu + lắp - thu, tách theo mục đích', () => {
  const rows = [
    e('2026-11-01', 'Tồn đầu kỳ hợp đồng', 5), e('2026-11-02', 'Lắp hợp đồng', 3), e('2026-11-03', 'Thu hợp đồng', 2),
    e('2026-11-04', 'Lắp trưng bày', 1), e('2026-11-05', 'Lắp test', 4), e('2026-11-06', 'Thu test', 1),
  ];
  assert.equal(balances(rows).get('p:1')?.get(10), 10);
  assert.equal(balances(rows, 'Hợp đồng').get('p:1')?.get(10), 6);
  assert.equal(balances(rows, 'Trưng bày').get('p:1')?.get(10), 1);
  assert.equal(balances(rows, 'Test').get('p:1')?.get(10), 3);
});

test('đổi máy chuyển số lượng từ loại cũ sang loại mới, tổng không đổi', () => {
  const rows = [
    e('2026-11-01', 'Lắp hợp đồng', 2), e('2026-12-01', 'Đổi đi hợp đồng', 1),
    e('2026-12-01', 'Đổi về hợp đồng', 1, { type_id: 20 }),
  ];
  const at = balances(rows).get('p:1');
  assert.deepEqual([at?.get(10), at?.get(20), sum(at)], [1, 1, 2]);
});

test('máy ngoài dự án được gom theo nơi đặt', () => {
  const rows = [e('2026-11-01', 'Lắp trưng bày', 2, { project_id: null, place: 'Showroom' })];
  assert.equal(balances(rows).get('x:Showroom')?.get(10), 2);
});

test('thu quá số đang có thì báo âm, không bù chéo giữa hợp đồng và test', () => {
  const rows = [e('2026-11-01', 'Lắp hợp đồng', 5), e('2026-11-02', 'Lắp test', 1), e('2026-11-03', 'Thu test', 2)];
  assert.deepEqual(shortages(rows), [{ type_id: 10, purpose: 'Test', left: -1 }]);
});

test('số theo sổ tính tới đúng ngày bảo trì; trước dòng đầu tiên thì chưa có gì để so', () => {
  const rows = [e('2026-11-10', 'Lắp hợp đồng', 3), e('2026-12-10', 'Thu hợp đồng', 1)];
  assert.equal(bookedAt(rows, 1, '2026-11-01'), null);
  assert.equal(bookedAt(rows, 1, '2026-11-30')?.get(10), 3);
  assert.equal(bookedAt(rows, 1, '2026-12-10')?.get(10), 2);
});

test('theo dõi tháng chỉ cộng dòng trong tháng và lọc được theo dự án', () => {
  const rows = [
    e('2026-11-30', 'Lắp hợp đồng', 9), e('2026-12-01', 'Lắp hợp đồng', 2), e('2026-12-31', 'Thu hợp đồng', 1),
    e('2026-12-15', 'Lắp test', 4, { project_id: 2 }),
  ];
  assert.deepEqual(monthly(rows, '2026-12').get(10), { 'Lắp hợp đồng': 2, 'Thu hợp đồng': 1, 'Lắp test': 4, net: 5 });
  assert.equal(monthly(rows, '2026-12', 1).get(10)?.net, 1);
});

test('máy test chưa thu: thu về trừ vào lô cũ nhất, thu hết thì biến mất', () => {
  const rows = [
    e('2026-12-20', 'Lắp test', 1), e('2026-12-01', 'Lắp test', 2), e('2026-12-22', 'Thu test', 2),
    e('2026-12-01', 'Lắp test', 1, { project_id: 2 }), e('2026-12-05', 'Thu test', 1, { project_id: 2 }),
  ];
  const [only, ...rest] = outstanding(rows, 'Test');
  assert.equal(rest.length, 0);
  assert.deepEqual([only.project_id, only.qty, only.since], [1, 1, '2026-12-20']);
});

test('tên công ty: in nhạt phần loại hình, giữ nguyên từng chữ', () => {
  assert.deepEqual(splitName('CÔNG TY TNHH THƯƠNG MẠI DỊCH VỤ HOA MAI'), ['CÔNG TY TNHH THƯƠNG MẠI DỊCH VỤ ', 'HOA MAI']);
  assert.deepEqual(splitName('Công ty Cổ phần Đầu tư Sao Biển'), ['Công ty Cổ phần Đầu tư ', 'Sao Biển']);
  // Không bắt đầu bằng loại hình công ty thì để nguyên; phần đậm không bao giờ trống.
  assert.deepEqual(splitName('TẬP ĐOÀN ABC'), ['', 'TẬP ĐOÀN ABC']);
  assert.deepEqual(splitName('CÔNG TY TNHH'), ['CÔNG TY ', 'TNHH']);
});

test('hạn hợp đồng: chỉ nhắc khi có ngày thật, chưa thu hồi, quá hạn hoặc còn trong 60 ngày', () => {
  const at = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  };
  const p = (end_date: string, status = 'Đang lắp') => contractAlert({ end_date, status });
  assert.deepEqual(p(at(-3)), { over: true, text: 'quá 3 ngày' });
  assert.deepEqual(p(at(0)), { over: false, text: 'hết hạn hôm nay' });
  assert.deepEqual(p(at(60)), { over: false, text: 'còn 60 ngày' });
  assert.equal(p(at(61)), null);
  assert.equal(p(at(-3), 'Thu hồi'), null);
  assert.equal(p('vô hạn'), null);
  assert.equal(p(''), null);
  assert.deepEqual(p(`${at(-1)}\nBiên bản bàn giao`), { over: true, text: 'quá 1 ngày' });
});
