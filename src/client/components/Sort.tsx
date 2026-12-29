import { useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from './Icon.tsx';

type Value = string | number;
export interface SortState {
  key: string;
  dir: 1 | -1;
}

/** Bấm tiêu đề cột để xếp: lần 1 tăng, lần 2 giảm, lần 3 về thứ tự gốc của sổ. */
export function useSort<T>(getters: Record<string, (row: T) => Value>, first: Record<string, 1 | -1> = {}) {
  const [sort, setSort] = useState<SortState | null>(null);
  const toggle = (key: string) => {
    const start = first[key] ?? 1;
    setSort((s) => (s?.key !== key ? { key, dir: start } : s.dir === start ? { key, dir: -start as 1 | -1 } : null));
  };
  const apply = (rows: T[]) => {
    const get = sort && getters[sort.key];
    if (!get) return rows;
    // Ô trống luôn nằm cuối, dù xếp chiều nào.
    return [...rows].sort((a, b) => {
      const x = get(a);
      const y = get(b);
      if (x === '' || y === '') return x === y ? 0 : x === '' ? 1 : -1;
      const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'vi', { numeric: true });
      return d * sort.dir;
    });
  };
  return { sort, toggle, apply };
}

export function SortTh(props: { id: string; by: { sort: SortState | null; toggle: (key: string) => void }; className?: string; children: ReactNode }) {
  const { sort, toggle } = props.by;
  const on = sort?.key === props.id;
  return (
    <th className={props.className} aria-sort={on ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
      <button type="button" className="th-sort" onClick={() => toggle(props.id)}>
        {props.children}
        <span className={on ? '' : 'th-idle'}>
          <Icon name={on && sort.dir === -1 ? 'down' : 'up'} size={14} />
        </span>
      </button>
    </th>
  );
}
