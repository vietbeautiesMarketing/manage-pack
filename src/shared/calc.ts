import { ACTIONS } from './types.ts';
import type { Action, Entry, Purpose, Visit } from './types.ts';

type Movement = Pick<Entry, 'project_id' | 'place' | 'type_id' | 'action' | 'qty'>;

export const signed = (e: { action: Action; qty: number }) => ACTIONS[e.action].sign * e.qty;
export const purposeOf = (e: { action: Action }): Purpose => ACTIONS[e.action].purpose;

/** Nơi đặt máy: một dự án, hoặc một địa điểm ngoài dự án (showroom, khách đang test...). */
export const locKey = (e: { project_id: number | null; place: string }) =>
  e.project_id !== null ? `p:${e.project_id}` : `x:${e.place}`;

export type Balance = Map<string, Map<number, number>>;

/** Số máy đang ở từng nơi, theo loại máy. */
export function balances(entries: Movement[], purpose?: Purpose): Balance {
  const out: Balance = new Map();
  for (const e of entries) {
    if (purpose && purposeOf(e) !== purpose) continue;
    const key = locKey(e);
    let byType = out.get(key);
    if (!byType) out.set(key, (byType = new Map()));
    byType.set(e.type_id, (byType.get(e.type_id) ?? 0) + signed(e));
  }
  return out;
}

/** Số máy đang ở ngoài của cả phòng, theo loại máy: tổng và từng nhóm. */
export function heldByType(entries: Movement[]) {
  const out = new Map<number, Record<Purpose | 'total', number>>();
  for (const e of entries) {
    const row = out.get(e.type_id) ?? { total: 0, 'Đang lắp': 0, 'Trưng bày': 0, Test: 0 };
    row.total += signed(e);
    row[purposeOf(e)] += signed(e);
    out.set(e.type_id, row);
  }
  return out;
}

export const sum = (m: Map<number, number> | undefined) =>
  m ? [...m.values()].reduce((a, b) => a + b, 0) : 0;

/** Loại máy bị âm (thu nhiều hơn đang có) trong các dòng của một nơi, xét riêng từng mục đích. */
export function shortages(entries: Movement[]) {
  const left = new Map<string, { type_id: number; purpose: Purpose; left: number }>();
  for (const e of entries) {
    const purpose = purposeOf(e);
    const key = `${locKey(e)}|${e.type_id}|${purpose}`;
    const cur = left.get(key) ?? { type_id: e.type_id, purpose, left: 0 };
    cur.left += signed(e);
    left.set(key, cur);
  }
  return [...left.values()].filter((x) => x.left < 0);
}

/** Số máy theo sổ tại một ngày; null nếu tới ngày đó dự án chưa có dòng nhật ký nào để so. */
export function bookedAt(entries: Entry[], projectId: number, date: string) {
  const rows = entries.filter((e) => e.project_id === projectId && e.date <= date);
  return rows.length ? (balances(rows).get(`p:${projectId}`) ?? new Map<number, number>()) : null;
}

/**
 * Máy còn chưa bảo trì sau các lần ghé, theo loại máy.
 * Lần ghé không ghi số máy đã làm thì coi như làm hết.
 */
export function unserviced(book: Map<number, number> | null | undefined, visits: Pick<Visit, 'lines'>[]) {
  const left = new Map([...(book ?? [])].filter(([, n]) => n > 0));
  for (const v of visits) {
    const lines = v.lines.filter((l) => l.done !== null);
    if (!lines.length) return new Map<number, number>();
    for (const l of lines) {
      const n = (left.get(l.type_id) ?? 0) - l.done!;
      if (n > 0) left.set(l.type_id, n);
      else left.delete(l.type_id);
    }
  }
  return left;
}

export interface MonthStatus {
  /** Các lần ghé trong tháng, mới nhất trước. */
  visits: Visit[];
  /** Số máy theo sổ tới hết tháng. */
  book: Map<number, number>;
  total: number;
  left: Map<number, number>;
  remaining: number;
}

/** Tình hình bảo trì trong một tháng (yyyy-mm), hỏi theo từng dự án. */
export function monthStatus(journal: Entry[], visits: Visit[], month: string) {
  const at = balances(journal.filter((e) => e.date.slice(0, 7) <= month));
  const byProject = new Map<number, Visit[]>();
  for (const v of visits) {
    if (v.date.startsWith(month)) byProject.set(v.project_id, [...(byProject.get(v.project_id) ?? []), v]);
  }
  return (projectId: number): MonthStatus => {
    const book = new Map([...(at.get(`p:${projectId}`) ?? [])].filter(([, n]) => n > 0));
    const inMonth = byProject.get(projectId) ?? [];
    const left = unserviced(book, inMonth);
    return { visits: inMonth, book, total: sum(book), left, remaining: sum(left) };
  };
}

export type MonthRow = Partial<Record<Action, number>> & { net: number };

/** Lắp / thu / đổi trong một tháng (yyyy-mm), cộng theo loại máy. */
export function monthly(entries: Entry[], month: string, projectId?: number) {
  const out = new Map<number, MonthRow>();
  for (const e of entries) {
    if (!e.date.startsWith(month)) continue;
    if (projectId !== undefined && e.project_id !== projectId) continue;
    const row = out.get(e.type_id) ?? { net: 0 };
    row[e.action] = (row[e.action] ?? 0) + e.qty;
    row.net += signed(e);
    out.set(e.type_id, row);
  }
  return out;
}

export interface Outstanding {
  key: string;
  project_id: number | null;
  place: string;
  type_id: number;
  qty: number;
  since: string;
}

/** Máy trưng bày/test chưa thu về. Thu về trừ vào lô đưa đi sớm nhất trước. */
export function outstanding(entries: Entry[], purpose: Purpose): Outstanding[] {
  const groups = new Map<string, Entry[]>();
  for (const e of entries) {
    if (purposeOf(e) !== purpose) continue;
    const key = `${locKey(e)}|${e.type_id}`;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const out: Outstanding[] = [];
  for (const [key, rows] of groups) {
    let returned = rows.filter((e) => signed(e) < 0).reduce((a, e) => a + e.qty, 0);
    const lots = rows.filter((e) => signed(e) > 0).sort((a, b) => a.date.localeCompare(b.date));
    let qty = 0;
    let since = '';
    for (const lot of lots) {
      const used = Math.min(returned, lot.qty);
      returned -= used;
      if (lot.qty > used) {
        qty += lot.qty - used;
        since ||= lot.date;
      }
    }
    if (qty > 0) {
      const { project_id, place, type_id } = rows[0];
      out.push({ key, project_id, place, type_id, qty, since });
    }
  }
  return out.sort((a, b) => a.since.localeCompare(b.since));
}
