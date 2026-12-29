import { useState } from 'react';
import { monthly } from '../../shared/calc.ts';
import { ACTION_NAMES } from '../../shared/types.ts';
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

  return (
    <>
      <div className="sheet-head">
        <h1>
          Lắp, thu, đổi trong {viMonth(month)}
          {project ? ` của ${project.code}` : ''}
        </h1>
        <MonthPicker value={month} onChange={setMonth} />
      </div>
      {types.length ? (
        <table className="grid fit">
          <thead>
            <tr>
              <th>Loại máy</th>
              {actions.map((a) => (
                <th key={a} className="num wrap">
                  {a}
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
              <th className="num">{plusMinus(total((r) => r.net))}</th>
            </tr>
          </thead>
          <tbody>
            {types.map((t) => {
              const r = byType.get(t.id)!;
              return (
                <tr key={t.id}>
                  <td className="nowrap" title={t.name}>{t.code}</td>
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
      ) : (
        <p className="empty">Không có phát sinh nào trong {viMonth(month)}.</p>
      )}
    </>
  );
}
