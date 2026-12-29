import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { signed } from '../../shared/calc.ts';
import type { MachineType } from '../../shared/types.ts';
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
  const out = useMemo(() => {
    const m = new Map<number, number>();
    for (const e of data.journal) m.set(e.type_id, (m.get(e.type_id) ?? 0) + signed(e));
    return m;
  }, [data.journal]);
  const most = Math.max(1, ...out.values());
  const by = useSort<MachineType>({ code: (t) => t.code, out: (t) => out.get(t.id) ?? 0 }, { out: -1 });
  const rows = by.apply(data.types.filter((t) => !query || matches(`${t.code} ${t.name} ${t.note}`, query)));
  const started = data.journal.length > 0;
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
              {started && (
                <SortTh id="out" by={by}>
                  Đang ở ngoài
                </SortTh>
              )}
              {hasNote && <th>Ghi chú</th>}
              <th>
                <span className="sr-only">Sửa, xóa</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => {
              const n = out.get(t.id) ?? 0;
              return (
                <tr key={t.id}>
                  <td className="stt">{data.types.indexOf(t) + 1}</td>
                  <td className="nowrap strong">{t.code}</td>
                  <td>
                    <MachineName name={t.name} />
                  </td>
                  {started && (
                    <td data-label="Đang ở ngoài">
                      {n ? (
                        <Link className="meter" to={`/${dept}/tong-hop?may=${t.id}`} title={`Xem các nơi đang có ${t.code}`}>
                          <b className={n < 0 ? 'bad' : ''}>{n}</b>
                          <i style={{ width: `${Math.max(0, n / most) * 100}%` }} />
                        </Link>
                      ) : (
                        <span className="zero">·</span>
                      )}
                    </td>
                  )}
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
