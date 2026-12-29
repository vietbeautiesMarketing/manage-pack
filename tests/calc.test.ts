import assert from 'node:assert/strict';
import { test } from 'node:test';
import { balances, bookedAt, heldByType, monthStatus, monthly, outstanding, shortages, sum, unserviced } from '../src/shared/calc.ts';
import { cleanName, sameName } from '../src/shared/names.ts';
import { contractAlert, missingPapers, nextStt, splitName } from '../src/client/format.ts';
import type { Action, Entry, Paper, Visit } from '../src/shared/types.ts';

let nextId = 1;
const e = (date: string, action: Action, qty: number, over: Partial<Entry> = {}): Entry => ({
  id: nextId++, date, action, qty, project_id: 1, place: '', type_id: 10,
  serial: '', person: '', note: '', swap_id: null, slip_group: null, papers: [], ...over,
});

test('tồn = tồn đầu + lắp - thu, tách theo mục đích', () => {
  const rows = [
    e('2026-11-01', 'Tồn đầu kỳ hợp đồng', 5), e('2026-11-02', 'Lắp hợp đồng', 3), e('2026-11-03', 'Thu hợp đồng', 2),
    e('2026-11-04', 'Lắp trưng bày', 1), e('2026-11-05', 'Lắp test', 4), e('2026-11-06', 'Thu test', 1),
  ];
  assert.equal(balances(rows).get('p:1')?.get(10), 10);
  assert.equal(balances(rows, 'Đang lắp').get('p:1')?.get(10), 6);
  assert.equal(balances(rows, 'Trưng bày').get('p:1')?.get(10), 1);
  assert.equal(balances(rows, 'Test').get('p:1')?.get(10), 3);
});

test('đổi máy: đổi về trừ loại cũ, đổi đi cộng loại mới, tổng không đổi', () => {
  const rows = [
    e('2026-11-01', 'Lắp hợp đồng', 2), e('2026-12-01', 'Đổi về hợp đồng', 1),
    e('2026-12-01', 'Đổi đi hợp đồng', 1, { type_id: 20 }),
  ];
  const at = balances(rows).get('p:1');
  assert.deepEqual([at?.get(10), at?.get(20), sum(at)], [1, 1, 2]);
});

test('loại máy: tổng bằng ba nhóm cộng lại, gồm cả máy ngoài dự án', () => {
  const rows = [
    e('2026-11-01', 'Lắp hợp đồng', 5), e('2026-11-02', 'Đổi về hợp đồng', 2), e('2026-11-02', 'Đổi đi hợp đồng', 2, { type_id: 20 }),
    e('2026-11-03', 'Lắp trưng bày', 3, { project_id: null, place: 'Showroom' }), e('2026-11-04', 'Lắp test', 1), e('2026-11-05', 'Thu test', 1),
  ];
  assert.deepEqual(heldByType(rows).get(10), { total: 6, 'Đang lắp': 3, 'Trưng bày': 3, Test: 0 });
  assert.deepEqual(heldByType(rows).get(20), { total: 2, 'Đang lắp': 2, 'Trưng bày': 0, Test: 0 });
});

test('máy ngoài dự án được gom theo nơi đặt', () => {
  const rows = [e('2026-11-01', 'Lắp trưng bày', 2, { project_id: null, place: 'Showroom' })];
  assert.equal(balances(rows).get('x:Showroom')?.get(10), 2);
});

test('thu quá số đang có thì báo âm, không bù chéo giữa máy đang lắp và máy test', () => {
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

const visit = (id: number, date: string, done: Record<number, number> | null, project_id = 1): Visit => ({
  id, date, project_id, technician: '', ref: '', note: '',
  lines: Object.entries(done ?? {}).map(([type_id, n]) => ({ type_id: Number(type_id), counted: null, done: n })),
});

test('bảo trì: có 10 máy mà làm 5 thì còn đúng 5, ghé thêm lần nữa thì trừ tiếp', () => {
  const rows = [e('2026-11-02', 'Lắp hợp đồng', 7), e('2026-11-02', 'Lắp hợp đồng', 3, { type_id: 11 }), e('2027-01-05', 'Lắp hợp đồng', 9)];
  const at = (visits: Visit[], month = '2026-12') => monthStatus(rows, visits, month)(1);
  const [a, b] = [visit(1, '2026-12-05', { 10: 5, 11: 0 }), visit(2, '2026-12-20', { 10: 2, 11: 1 })];
  assert.deepEqual([at([]).total, at([]).remaining, at([]).visits.length], [10, 10, 0]);
  assert.deepEqual([at([a]).remaining, [...at([a]).left]], [5, [[10, 2], [11, 3]]]);
  assert.deepEqual([at([b, a]).remaining, [...at([b, a]).left]], [2, [[11, 2]]]);
  // Sang tháng mới là đếm lại từ đầu, và máy lắp tháng sau không tính cho tháng này.
  assert.deepEqual([at([b, a], '2027-01').total, at([b, a], '2027-01').remaining], [19, 19]);
  // Ghi dư số máy thì không ra số âm; dự án khác không bị trừ lây.
  assert.equal(at([visit(3, '2026-12-01', { 10: 50, 11: 3 })]).remaining, 0);
  assert.equal(at([visit(4, '2026-12-01', { 10: 5 }, 2)]).remaining, 10);
});

test('bảo trì: lần ghé không ghi số máy đã làm thì coi như làm hết', () => {
  const book = new Map([[10, 4]]);
  assert.equal(sum(unserviced(book, [visit(1, '2026-12-01', null)])), 0);
  const onlyCounted = { ...visit(2, '2026-12-01', null), lines: [{ type_id: 10, counted: 4, done: null }] };
  assert.equal(sum(unserviced(book, [onlyCounted])), 0);
  assert.equal(sum(unserviced(book, [])), 4);
});

test('giấy tờ còn thiếu: đếm theo từng loại, các dòng chung một bộ chỉ tính một', () => {
  const p = (kind: Paper['kind'], state: Paper['state']): Paper => ({ kind, state, date: '', note: '' });
  const di = { slip_group: 'a', papers: [p('Phiếu', 'Chưa có'), p('Phụ lục', 'Chưa có'), p('Hợp đồng', 'Đã nhận')] };
  const rows = [
    e('2026-12-01', 'Đổi đi hợp đồng', 1, di), e('2026-12-01', 'Đổi đi hợp đồng', 2, di),
    e('2026-12-01', 'Đổi về hợp đồng', 1, { slip_group: 'b', papers: [p('Phiếu', 'Chưa có')] }),
    e('2026-12-02', 'Lắp hợp đồng', 1, { papers: [p('Biên bản', '')] }), e('2026-12-03', 'Lắp hợp đồng', 1),
  ];
  assert.equal(missingPapers(rows), 3);
  assert.deepEqual([missingPapers(rows, 'Phiếu'), missingPapers(rows, 'Phụ lục'), missingPapers(rows, 'Biên bản'), missingPapers(rows, 'Hợp đồng')], [2, 1, 0, 0]);
});

test('tên nhân viên: khác hoa thường, khoảng trắng hay bảng mã dấu vẫn là một người', () => {
  assert.equal(cleanName('  Trần   Văn  A '), 'Trần Văn A');
  assert.ok(sameName('Trần Văn Hòa'.normalize('NFD'), ' trần văn hòa'));
  assert.ok(!sameName('Trần Văn Hòa', 'Trần Văn Hoa'));
});

test('STT mới nối tiếp số lớn nhất, không đếm theo số dòng', () => {
  assert.equal(nextStt([]), 1);
  assert.equal(nextStt([{ stt: 2 }, { stt: 30 }, { stt: 30 }, { stt: null }]), 31);
});
