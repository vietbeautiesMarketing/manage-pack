import { useState } from 'react';
import type { Staff } from '../../shared/types.ts';
import { Icon } from '../components/Icon.tsx';
import { ROLES } from '../components/PersonField.tsx';
import type { Role } from '../components/PersonField.tsx';
import { Segments } from '../components/Segments.tsx';
import { useOpenPanel } from '../panels.tsx';
import { useUi, useWorkbook } from '../store.tsx';

const ALL = 'Tất cả';
const FILTERS = [ALL, ...Object.values(ROLES)];

export function NhanVien() {
  const { data, save } = useWorkbook();
  const openPanel = useOpenPanel();
  const ui = useUi();
  const [filter, setFilter] = useState(ALL);
  const rows = data.staff.filter((s) => filter === ALL || (filter === ROLES.technician ? s.technician : s.manager));

  const remove = async (s: Staff) => {
    const ok = await ui.confirm({
      title: `Bỏ ${s.name} khỏi danh sách?`,
      message: 'Tên này sẽ không còn trong ô chọn. Những dòng đã ghi tên này vẫn giữ nguyên.',
      action: 'Bỏ khỏi danh sách',
      danger: true,
    });
    if (ok) await save(`/staff/${s.id}`, 'DELETE', undefined, `Đã bỏ ${s.name} khỏi danh sách.`);
  };

  return (
    <>
      <div className="sheet-head">
        <div className="titles">
          <h1>Nhân viên</h1>
          <p className="muted">Danh sách để chọn khi ghi nhật ký, bảo trì và dự án. Dùng chung cho PKD1 và PKD2.</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn" onClick={() => openPanel({ kind: 'staff' })}>
            <Icon name="plus" size={18} /> Thêm nhân viên
          </button>
        </div>
      </div>
      {data.staff.length > 0 && (
        <div className="tools">
          <Segments label="Vai trò" options={FILTERS} value={filter} onChange={setFilter} />
        </div>
      )}
      {rows.length ? (
        <table className="grid cards">
          <thead>
            <tr>
              <th className="stt">STT</th>
              <th className="wide">Họ và tên</th>
              <th>Vai trò</th>
              <th>
                <span className="sr-only">Sửa, xóa</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s, i) => (
              <tr key={s.id}>
                <td className="stt">{i + 1}</td>
                <td className="strong">{s.name}</td>
                <td>
                  {(Object.keys(ROLES) as Role[])
                    .filter((r) => s[r])
                    .map((r) => (
                      <span key={r} className="tag">
                        {ROLES[r]}
                      </span>
                    ))}
                </td>
                <td className="row-actions">
                  <button type="button" onClick={() => openPanel({ kind: 'staff', staff: s })}>
                    Sửa
                  </button>
                  <button type="button" className="del" onClick={() => void remove(s)}>
                    Xóa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="empty">{data.staff.length ? 'Chưa có ai ở vai trò này.' : 'Chưa có ai trong danh sách. Bấm “Thêm nhân viên” để bắt đầu.'}</p>
      )}
    </>
  );
}
