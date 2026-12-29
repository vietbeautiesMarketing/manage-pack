import { useMemo, useState } from 'react';
import { signed } from '../../shared/calc.ts';
import type { MachineType } from '../../shared/types.ts';
import { Dialog } from '../components/Dialog.tsx';
import { matches } from '../format.ts';
import { useUi, useWorkbook } from '../store.tsx';

export function LoaiMay() {
  const { data, save } = useWorkbook();
  const ui = useUi();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<MachineType | 'new' | null>(null);
  const out = useMemo(() => {
    const m = new Map<number, number>();
    for (const e of data.journal) m.set(e.type_id, (m.get(e.type_id) ?? 0) + signed(e));
    return m;
  }, [data.journal]);
  const rows = data.types.filter((t) => !query || matches(`${t.code} ${t.name} ${t.note}`, query));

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
        <h1>Danh mục {data.types.length} loại máy</h1>
        <button type="button" className="btn btn-main" onClick={() => setEditing('new')}>
          Thêm loại máy
        </button>
        <input className="search" type="search" aria-label="Tìm loại máy" placeholder="Tìm mã hoặc tên máy" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {rows.length ? (
        <table className="grid fit">
          <thead>
            <tr>
              <th>Mã loại máy</th>
              <th className="wide">Tên loại máy</th>
              <th className="num">Đang ở ngoài</th>
              <th>Ghi chú</th>
              <th>
                <span className="sr-only">Sửa, xóa</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id}>
                <td className="nowrap strong">{t.code}</td>
                <td>{t.name}</td>
                <td className={`num ${out.get(t.id) ? '' : 'zero'}`}>{out.get(t.id) || '·'}</td>
                <td className="pre">{t.note}</td>
                <td className="row-actions">
                  <button type="button" className="btn-text" onClick={() => setEditing(t)}>
                    Sửa
                  </button>
                  <button type="button" className="btn-text" onClick={() => void remove(t)}>
                    Xóa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="empty">Không có loại máy nào khớp “{query}”.</p>
      )}
      {editing && <TypeForm type={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function TypeForm({ type, onClose }: { type?: MachineType; onClose: () => void }) {
  const { save } = useWorkbook();
  const [t, setT] = useState({ code: type?.code ?? '', name: type?.name ?? '', note: type?.note ?? '' });
  return (
    <Dialog title={type ? `Sửa loại máy ${type.code}` : 'Thêm loại máy'} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = type
            ? await save(`/types/${type.id}`, 'PUT', t, 'Đã lưu thay đổi.')
            : await save('/types', 'POST', t, `Đã thêm loại máy ${t.code}.`);
          if (ok) onClose();
        }}
      >
        <div className="form-grid">
          <label className="field span2">
            <span>Mã loại máy</span>
            <input required maxLength={60} value={t.code} onChange={(e) => setT({ ...t, code: e.target.value })} />
          </label>
          <label className="field span2">
            <span>Tên loại máy</span>
            <input required maxLength={300} value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} />
          </label>
          <label className="field span2">
            <span>Ghi chú</span>
            <textarea rows={2} maxLength={2000} value={t.note} onChange={(e) => setT({ ...t, note: e.target.value })} />
          </label>
        </div>
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>
            Quay lại
          </button>
          <button className="btn btn-main">{type ? 'Lưu thay đổi' : 'Thêm loại máy'}</button>
        </div>
      </form>
    </Dialog>
  );
}
