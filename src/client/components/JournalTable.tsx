import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { locKey, purposeOf, signed } from '../../shared/calc.ts';
import { ACTION_NAMES } from '../../shared/types.ts';
import type { Action, Entry, Project } from '../../shared/types.ts';
import { plusMinus, viDate } from '../format.ts';
import { placeName, useUi, useWorkbook } from '../store.tsx';
import { Dialog } from './Dialog.tsx';
import { ProjectPicker, TypePicker } from './Picker.tsx';

const PAGE = 100;

const tone = (a: Action) => (a.startsWith('Đổi') ? 'swap' : signed({ action: a, qty: 1 }) > 0 ? 'in' : 'out');

/**
 * Danh sách phát sinh, mới nhất trước. history: mọi dòng của dự án đang xem;
 * có history thì bỏ cột dự án và thêm cột số máy còn lại sau từng dòng.
 */
export function JournalTable({ entries, history, empty }: { entries: Entry[]; history?: Entry[]; empty: string }) {
  const single = !!history;
  const { data, dept, projects, types, save } = useWorkbook();
  const ui = useUi();
  const [limit, setLimit] = useState(PAGE);
  const [editing, setEditing] = useState<Entry | null>(null);

  // Tồn của đúng loại máy + mục đích đó ngay sau từng dòng.
  const after = useMemo(() => {
    const out = new Map<number, number>();
    const left = new Map<string, number>();
    for (const e of [...(history ?? [])].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)) {
      const key = `${locKey(e)}|${e.type_id}|${purposeOf(e)}`;
      left.set(key, (left.get(key) ?? 0) + signed(e));
      out.set(e.id, left.get(key)!);
    }
    return out;
  }, [history]);

  if (!entries.length) return <p className="empty">{empty}</p>;

  const remove = async (e: Entry) => {
    const what = `${viDate(e.date)}: ${e.action}, ${e.qty} máy ${types.get(e.type_id)?.code}`;
    const ok = await ui.confirm({
      title: 'Xóa dòng nhật ký này?',
      message: `${what}. ${e.swap_id ? 'Dòng còn lại của lần đổi máy này vẫn giữ nguyên. ' : ''}Xóa rồi không lấy lại được.`,
      action: 'Xóa dòng',
      danger: true,
    });
    if (ok) await save(`/journal/${e.id}`, 'DELETE', undefined, 'Đã xóa dòng nhật ký.');
  };

  return (
    <>
      <table className="grid">
        <thead>
          <tr>
            <th>Ngày</th>
            {!single && <th>Mã dự án</th>}
            {!single && <th className="wide">Tên dự án / Nơi đặt</th>}
            <th>Hành động</th>
            <th>Loại máy</th>
            <th className="num">Số lượng</th>
            {single && <th className="num">Còn lại</th>}
            <th>Serial</th>
            <th>Người thực hiện</th>
            <th>Biên bản</th>
            <th className="wide">Ghi chú</th>
            <th>
              <span className="sr-only">Sửa, xóa</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.slice(0, limit).map((e) => (
            <tr key={e.id}>
              <td className="nowrap">{viDate(e.date)}</td>
              {!single && (
                <td className="nowrap">
                  {e.project_id !== null ? (
                    <Link to={`/${dept}/nhat-ky?da=${e.project_id}`}>{projects.get(e.project_id)?.code}</Link>
                  ) : (
                    <span className="muted">Ngoài dự án</span>
                  )}
                </td>
              )}
              {!single && <td>{placeName(e, projects)}</td>}
              <td className="nowrap">
                <span className={`act act-${tone(e.action)}`}>{e.action}</span>
              </td>
              <td className="nowrap" title={types.get(e.type_id)?.name}>
                {types.get(e.type_id)?.code}
              </td>
              <td className={`num strong act-${tone(e.action)}`}>{plusMinus(signed(e))}</td>
              {single && <td className="num">{after.get(e.id)}</td>}
              <td>{e.serial}</td>
              <td>{e.person}</td>
              <td>{e.ref}</td>
              <td className="pre">{e.note}</td>
              <td className="row-actions">
                <button type="button" className="btn-text" onClick={() => setEditing(e)}>
                  Sửa
                </button>
                <button type="button" className="btn-text" onClick={() => void remove(e)}>
                  Xóa
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {entries.length > limit && (
        <button type="button" className="btn more" onClick={() => setLimit(limit + PAGE)}>
          Xem thêm {Math.min(PAGE, entries.length - limit)} dòng (còn {entries.length - limit})
        </button>
      )}
      {editing && <EditEntry entry={editing} projects={data.projects} onClose={() => setEditing(null)} />}
    </>
  );
}

function EditEntry({ entry, projects, onClose }: { entry: Entry; projects: Project[]; onClose: () => void }) {
  const { data, save } = useWorkbook();
  const [e, setE] = useState({ ...entry, qty: String(entry.qty) });
  const [error, setError] = useState('');
  const set = (change: Partial<typeof e>) => setE((old) => ({ ...old, ...change }));
  return (
    <Dialog title="Sửa dòng nhật ký" onClose={onClose}>
      <form
        onSubmit={async (ev) => {
          ev.preventDefault();
          if (!/^[1-9]\d*$/.test(e.qty)) return setError('Số lượng phải là số nguyên lớn hơn 0.');
          if (!e.type_id) return setError('Chọn loại máy.');
          if (e.project_id === null && !e.place.trim()) return setError('Chọn mã dự án.');
          setError('');
          const { id: _id, swap_id: _swap, ...rest } = e;
          if (await save(`/journal/${entry.id}`, 'PUT', { ...rest, qty: Number(e.qty) }, 'Đã lưu thay đổi.')) onClose();
        }}
      >
        <div className="form-grid">
          <label className="field">
            <span>Ngày</span>
            <input type="date" required value={e.date} onChange={(ev) => set({ date: ev.target.value })} />
          </label>
          <label className="field">
            <span>Hành động</span>
            <select value={e.action} onChange={(ev) => set({ action: ev.target.value as Action })}>
              {ACTION_NAMES.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          {entry.place ? (
            <label className="field span2">
              <span>Nơi đặt máy</span>
              <input required maxLength={200} value={e.place} onChange={(ev) => set({ place: ev.target.value })} />
            </label>
          ) : (
            <ProjectPicker label="Mã dự án" className="span2" projects={projects} value={e.project_id} onChange={(project_id) => set({ project_id })} />
          )}
          <TypePicker label="Loại máy" types={data.types} value={e.type_id || null} onChange={(id) => set({ type_id: id ?? 0 })} />
          <label className="field">
            <span>Số lượng</span>
            <input inputMode="numeric" value={e.qty} onChange={(ev) => set({ qty: ev.target.value })} />
          </label>
          <label className="field">
            <span>Serial</span>
            <input maxLength={200} value={e.serial} onChange={(ev) => set({ serial: ev.target.value })} />
          </label>
          <label className="field">
            <span>Người thực hiện</span>
            <input maxLength={200} value={e.person} onChange={(ev) => set({ person: ev.target.value })} />
          </label>
          <label className="field span2">
            <span>Biên bản / Tham chiếu</span>
            <input maxLength={200} value={e.ref} onChange={(ev) => set({ ref: ev.target.value })} />
          </label>
          <label className="field span2">
            <span>Ghi chú</span>
            <textarea rows={2} maxLength={2000} value={e.note} onChange={(ev) => set({ note: ev.target.value })} />
          </label>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>
            Quay lại
          </button>
          <button className="btn btn-main">Lưu thay đổi</button>
        </div>
      </form>
    </Dialog>
  );
}
