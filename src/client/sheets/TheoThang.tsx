import { useState } from 'react';
import { monthly } from '../../shared/calc.ts';
import { ACTION_NAMES, ACTIONS } from '../../shared/types.ts';
import type { Project } from '../../shared/types.ts';
import { MonthPicker } from '../components/MonthPicker.tsx';
import { plusMinus, thisMonth, viMonth } from '../format.ts';
import { useWorkbook } from '../store.tsx';

export function TheoThang({ project }: { project?: Project }) {
  const { data } = useWorkbook();
  const [month, setMonth] = useState(thisMonth());
  const byType = monthly(data.journal, month, project?.id);
  const types = data.types.filter((t) => byType.has(t.id));
  const total = (pick: (r: NonNullable<ReturnType<typeof byType.get>>) => number) => [...byType.values()].reduce((a, r) => a + pick(r), 0);
  // Cột tồn đầu kỳ chỉ có ở tháng nhập số ban đầu.
  const actions = ACTION_NAMES.filter((a) => a !== 'Tồn đầu kỳ hợp đồng' || total((r) => r[a] ?? 0) > 0);

  const net = total((r) => r.net);

  return (
    <>
      <div className="sheet-head">
        <div className="titles">
          <h1>Lắp, thu, đổi trong {viMonth(month)}</h1>
          <p className="muted">
            {types.length
              ? `${types.length} loại máy có thay đổi, số máy ở khách ${net > 0 ? `tăng ${net}` : net < 0 ? `giảm ${-net}` : 'không đổi'}.`
              : `Không có phát sinh nào trong ${viMonth(month)}.`}
          </p>
        </div>
        <div className="head-actions">
          <MonthPicker value={month} onChange={setMonth} />
        </div>
      </div>
      {types.length > 0 && (
        <table className="grid matrix">
          <thead>
            <tr>
              <th>Loại máy</th>
              {actions.map((a) => (
                <th key={a} className="num wrap">
                  {ACTIONS[a].label}
                </th>
              ))}
              <th className="num wrap">Chênh lệch</th>
            </tr>
            <tr className="totals">
              <th>Tổng</th>
              {actions.map((a) => (
                <th key={a} className="num">
                  {total((r) => r[a] ?? 0)}
                </th>
              ))}
              <th className="num">{plusMinus(net)}</th>
            </tr>
          </thead>
          <tbody>
            {types.map((t) => {
              const r = byType.get(t.id)!;
              return (
                <tr key={t.id}>
                  <td className="nowrap strong" title={t.name}>
                    {t.code}
                  </td>
                  {actions.map((a) => (
                    <td key={a} className={`num ${r[a] ? '' : 'zero'}`}>
                      {r[a] ?? '·'}
                    </td>
                  ))}
                  <td className={`num strong ${r.net < 0 ? 'bad' : ''}`}>{plusMinus(r.net)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}
