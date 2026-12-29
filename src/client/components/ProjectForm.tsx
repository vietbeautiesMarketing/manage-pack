import { useState } from 'react';
import type { Project } from '../../shared/types.ts';
import { useWorkbook } from '../store.tsx';
import { Drawer } from './Drawer.tsx';
import { PersonField } from './PersonField.tsx';

const EMPTY: Omit<Project, 'id'> = {
  code: '', name: '', address: '', contract_no: '', contract_date: '', end_date: '', manager: '', status: '',
  contract_machines: '', doc_note: '', note: '', acct_note: '',
};

const FIELDS: { key: keyof typeof EMPTY; label: string; span?: boolean; long?: boolean; required?: boolean; hint?: string }[] = [
  { key: 'code', label: 'Mã dự án', required: true, hint: 'KH0…' },
  { key: 'status', label: 'Tình trạng', hint: 'Đang lắp, Thu hồi…' },
  { key: 'name', label: 'Tên dự án', required: true, span: true },
  { key: 'address', label: 'Địa chỉ', span: true },
  { key: 'contract_no', label: 'Số hợp đồng' },
  { key: 'manager', label: 'Người phụ trách' },
  { key: 'contract_date', label: 'Ngày hợp đồng', hint: 'dd/mm/yyyy' },
  { key: 'end_date', label: 'Ngày kết thúc', hint: 'dd/mm/yyyy hoặc “vô hạn”' },
  { key: 'contract_machines', label: 'Máy lắp theo hợp đồng', span: true, long: true },
  { key: 'doc_note', label: 'Phiếu bảo hành, phụ lục', span: true, long: true },
  { key: 'note', label: 'Ghi chú', span: true, long: true },
  { key: 'acct_note', label: 'Ghi chú kế toán', span: true, long: true },
];

export function ProjectForm({ project, onClose }: { project?: Project; onClose: () => void }) {
  const { save } = useWorkbook();
  const [p, setP] = useState<Omit<Project, 'id'>>(project ?? EMPTY);
  return (
    <Drawer title={project ? `Sửa dự án ${project.code}` : 'Thêm dự án'} onClose={onClose}>
      <form
        className="drawer-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const body = Object.fromEntries(FIELDS.map((f) => [f.key, p[f.key]]));
          const ok = project
            ? await save(`/projects/${project.id}`, 'PUT', body, 'Đã lưu thay đổi.')
            : await save('/projects', 'POST', body, `Đã thêm dự án ${p.code}.`);
          if (ok) onClose();
        }}
      >
        <div className="drawer-body">
        <div className="form-grid">
          {FIELDS.map((f) => {
            if (f.key === 'manager') {
              return <PersonField key={f.key} label={f.label} role="manager" value={p.manager} onChange={(manager) => setP({ ...p, manager })} />;
            }
            const common = {
              value: p[f.key],
              placeholder: f.hint,
              required: f.required,
              maxLength: f.long || f.key === 'address' ? 2000 : f.key === 'code' ? 60 : 200,
              onChange: (e: { target: { value: string } }) => setP({ ...p, [f.key]: e.target.value }),
            };
            return (
              <label key={f.key} className={`field ${f.span ? 'span2' : ''}`}>
                <span>{f.label}</span>
                {f.long ? <textarea rows={2} {...common} /> : <input {...common} />}
              </label>
            );
          })}
        </div>
        </div>
        <div className="drawer-foot">
          <button className="btn btn-main">{project ? 'Lưu thay đổi' : 'Thêm dự án'}</button>
          <button type="button" className="btn" onClick={onClose}>
            Đóng
          </button>
        </div>
      </form>
    </Drawer>
  );
}
