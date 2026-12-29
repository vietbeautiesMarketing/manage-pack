import { ACTIONS } from './types.ts';
import type { Action, Entry, Purpose } from './types.ts';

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
