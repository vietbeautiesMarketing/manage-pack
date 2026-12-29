import { useState } from 'react';
import { ACTION_NAMES, ACTIONS } from '../../shared/types.ts';
import type { Action, Entry } from '../../shared/types.ts';
import { useWorkbook } from '../store.tsx';
import { Drawer } from './Drawer.tsx';
import { PaperFields } from './PaperFields.tsx';
import { PersonField } from './PersonField.tsx';
import { ProjectPicker, TypePicker } from './Picker.tsx';

export function EditEntry({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const { data, save } = useWorkbook();
  const [e, setE] = useState({ ...entry, qty: String(entry.qty) });
  const [error, setError] = useState('');
  const shared = data.journal.filter((x) => entry.slip_group && x.slip_group === entry.slip_group).length;
  const set = (change: Partial<typeof e>) => setE((old) => ({ ...old, ...change }));
  return (
    <Drawer title="Sửa dòng nhật ký" onClose={onClose}>
      <form
        className="drawer-form"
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
        <div className="drawer-body">
        <div className="form-grid">
          <label className="field">
            <span>Ngày</span>
            <input type="date" required value={e.date} onChange={(ev) => set({ date: ev.target.value })} />
          </label>
          <label className="field">
            <span>Hành động</span>
            <select value={e.action} onChange={(ev) => set({ action: ev.target.value as Action })}>
              {ACTION_NAMES.map((a) => (
                <option key={a} value={a}>
                  {ACTIONS[a].label}
                </option>
              ))}
            </select>
          </label>
          {entry.place ? (
            <label className="field span2">
              <span>Nơi đặt máy</span>
              <input required maxLength={200} value={e.place} onChange={(ev) => set({ place: ev.target.value })} />
            </label>
          ) : (
            <ProjectPicker label="Mã dự án" className="span2" projects={data.projects} value={e.project_id} onChange={(project_id) => set({ project_id })} />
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
          <PersonField label="Người thực hiện" role="any" value={e.person} onChange={(person) => set({ person })} />
          <label className="field span2">
            <span>Ghi chú</span>
            <textarea rows={2} maxLength={2000} value={e.note} onChange={(ev) => set({ note: ev.target.value })} />
          </label>
        </div>
        <PaperFields
          title={shared > 1 ? `Giấy tờ (dùng chung cho ${shared} dòng ghi cùng lúc)` : 'Giấy tờ'}
          value={e.papers}
          onChange={(papers) => set({ papers })}
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        </div>
        <div className="drawer-foot">
          <button className="btn btn-main">Lưu thay đổi</button>
          <button type="button" className="btn" onClick={onClose}>
            Đóng
          </button>
        </div>
      </form>
    </Drawer>
  );
}
