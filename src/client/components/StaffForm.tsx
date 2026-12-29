import { useState } from 'react';
import type { Staff } from '../../shared/types.ts';
import { useWorkbook } from '../store.tsx';
import { Drawer } from './Drawer.tsx';
import { ROLES } from './PersonField.tsx';
import type { Role } from './PersonField.tsx';

export function StaffForm({ staff, onClose }: { staff?: Staff; onClose: () => void }) {
  const { save } = useWorkbook();
  const [s, setS] = useState({ name: staff?.name ?? '', technician: staff?.technician ?? true, manager: staff?.manager ?? false });
  const [error, setError] = useState('');
  return (
    <Drawer title={staff ? 'Sửa nhân viên' : 'Thêm nhân viên'} onClose={onClose}>
      <form
        className="drawer-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!s.technician && !s.manager) return setError('Chọn ít nhất một vai trò.');
          setError('');
          const ok = staff
            ? await save(`/staff/${staff.id}`, 'PUT', s, 'Đã lưu thay đổi.')
            : await save('/staff', 'POST', s, `Đã thêm ${s.name.trim()}.`);
          if (ok) onClose();
        }}
      >
        <div className="drawer-body">
          <label className="field">
            <span>Họ và tên</span>
            <input required maxLength={200} value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} />
          </label>
          {staff && <p className="muted">Sửa tên thì nhật ký, bảo trì và dự án đã ghi tên cũ cũng đổi theo.</p>}
          <fieldset className="roles">
            <legend>Vai trò</legend>
            {(Object.keys(ROLES) as Role[]).map((r) => (
              <label key={r} className="check">
                <input type="checkbox" checked={s[r]} onChange={(e) => setS({ ...s, [r]: e.target.checked })} />
                {ROLES[r]}
              </label>
            ))}
          </fieldset>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="drawer-foot">
          <button className="btn btn-main">{staff ? 'Lưu thay đổi' : 'Thêm nhân viên'}</button>
          <button type="button" className="btn" onClick={onClose}>
            Đóng
          </button>
        </div>
      </form>
    </Drawer>
  );
}
