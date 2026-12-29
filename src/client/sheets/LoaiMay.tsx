import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { heldByType } from '../../shared/calc.ts';
import { PURPOSES } from '../../shared/types.ts';
import type { MachineType, Purpose } from '../../shared/types.ts';
import { Icon } from '../components/Icon.tsx';
import { MachineName } from '../components/Name.tsx';
import { SortTh, useSort } from '../components/Sort.tsx';
import { matches } from '../format.ts';
import { useOpenPanel } from '../panels.tsx';
import { useUi, useWorkbook } from '../store.tsx';

export function LoaiMay() {
  const { data, dept, save } = useWorkbook();
  const openPanel = useOpenPanel();
  const ui = useUi();
  const [query, setQuery] = useState('');
  const out = useMemo(() => heldByType(data.journal), [data.journal]);
  const held = (t: MachineType, what: Purpose | 'total') => out.get(t.id)?.[what] ?? 0;
  const most = Math.max(1, ...[...out.values()].map((r) => r.total));
  const by = useSort<MachineType>(
    { code: (t) => t.code, out: (t) => held(t, 'total'), 'Đang lắp': (t) => held(t, 'Đang lắp'), 'Trưng bày': (t) => held(t, 'Trưng bày'), Test: (t) => held(t, 'Test') },
    { out: -1, 'Đang lắp': -1, 'Trưng bày': -1, Test: -1 },
  );
  const rows = by.apply(data.types.filter((t) => !query || matches(`${t.code} ${t.name} ${t.note}`, query)));
  const hasNote = data.types.some((t) => t.note);

  const remove = async (t: MachineType) => {
    const ok = await ui.confirm({
      title: `Xóa loại máy ${t.code}?`,
      message: `${t.name}. Xóa rồi không lấy lại được. Loại máy đã có trong nhật ký thì không xóa được.`,
      action: 'Xóa loại máy',
      danger: true,
    });
    if (ok) await save(`/types/${t.id}`, 'DELETE', undefined, `Đã xóa loại máy ${t.code}.`);
  };

  return (
    <>
      <div className="sheet-head">
        <div className="titles">
          <h1>Loại máy</h1>
          <p className="muted">{data.types.length} loại máy của {dept.toUpperCase()}.</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn" onClick={() => openPanel({ kind: 'type' })}>
            <Icon name="plus" size={18} /> Thêm loại máy
          </button>
        </div>
      </div>
      <div className="tools">
        <input className="search" type="search" aria-label="Tìm loại máy" placeholder="Tìm mã hoặc tên máy" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {rows.length ? (
        <table className="grid cards">
          <thead>
            <tr>
              <th className="stt">STT</th>
              <SortTh id="code" by={by}>
                Mã loại máy
              </SortTh>
              <th className="wide">Tên loại máy</th>
              <SortTh id="out" by={by}>
                Đang ở ngoài
              </SortTh>
              {PURPOSES.map((p) => (
                <SortTh key={p} id={p} by={by} className="num">
                  {p}
                </SortTh>
              ))}
              {hasNote && <th>Ghi chú</th>}
              <th>
                <span className="sr-only">Sửa, xóa</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => {
              const n = held(t, 'total');
              return (
                <tr key={t.id}>
                  <td className="stt">{data.types.indexOf(t) + 1}</td>
                  <td className="nowrap strong">{t.code}</td>
                  <td>
                    <MachineName name={t.name} />
                  </td>
                  <td data-label="Đang ở ngoài" className={n ? '' : 'zero'}>
                    {n ? (
                      <Link className="meter" to={`/${dept}/tong-hop?may=${t.id}`} title={`Xem các nơi đang có ${t.code}`}>
                        <b className={n < 0 ? 'bad' : ''}>{n}</b>
                        <i style={{ width: `${Math.max(0, n / most) * 100}%` }} />
                      </Link>
                    ) : (
                      '·'
                    )}
                  </td>
                  {PURPOSES.map((p) => {
                    const k = held(t, p);
                    return (
                      <td key={p} data-label={p} className={`num ${k < 0 ? 'bad' : ''} ${k ? '' : 'zero'}`}>
                        {k || '·'}
                      </td>
                    );
                  })}
                  {hasNote && <td className="pre">{t.note}</td>}
                  <td className="row-actions">
                    <button type="button" onClick={() => openPanel({ kind: 'type', type: t })}>
                      Sửa
                    </button>
                    <button type="button" className="del" onClick={() => void remove(t)}>
                      Xóa
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="empty">Không có loại máy nào khớp “{query}”.</p>
      )}
    </>
  );
}
