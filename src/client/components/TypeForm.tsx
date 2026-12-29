import { useState } from 'react';
import type { MachineType } from '../../shared/types.ts';
import { useWorkbook } from '../store.tsx';
import { Drawer } from './Drawer.tsx';

export function TypeForm({ type, onClose }: { type?: MachineType; onClose: () => void }) {
  const { save } = useWorkbook();
  const [t, setT] = useState({ code: type?.code ?? '', name: type?.name ?? '', note: type?.note ?? '' });
  return (
    <Drawer title={type ? `Sửa loại máy ${type.code}` : 'Thêm loại máy'} onClose={onClose}>
      <form
        className="drawer-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = type
            ? await save(`/types/${type.id}`, 'PUT', t, 'Đã lưu thay đổi.')
            : await save('/types', 'POST', t, `Đã thêm loại máy ${t.code}.`);
          if (ok) onClose();
        }}
      >
        <div className="drawer-body">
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
        </div>
        <div className="drawer-foot">
          <button className="btn btn-main">{type ? 'Lưu thay đổi' : 'Thêm loại máy'}</button>
          <button type="button" className="btn" onClick={onClose}>
            Đóng
          </button>
        </div>
      </form>
    </Drawer>
  );
}
