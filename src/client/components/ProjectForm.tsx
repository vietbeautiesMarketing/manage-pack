import { useState } from 'react';
import type { Project } from '../../shared/types.ts';
import { nextStt } from '../format.ts';
import { useWorkbook } from '../store.tsx';
import { Drawer } from './Drawer.tsx';
import { PersonField } from './PersonField.tsx';

type Fields = Omit<Project, 'id' | 'stt'>;
const EMPTY: Fields = {
  code: '', name: '', address: '', contract_no: '', contract_date: '', end_date: '', manager: '', status: '',
  contract_machines: '', doc_note: '', note: '', acct_note: '',
};

const FIELDS: { key: keyof typeof EMPTY; label: string; span?: boolean; long?: boolean; required?: boolean; hint?: string }[] = [
  { key: 'code', label: 'Mã dự án', required: true, hint: 'KH0…' },
  { key: 'name', label: 'Tên dự án', required: true, span: true },
  { key: 'address', label: 'Địa chỉ', span: true },
  { key: 'contract_no', label: 'Số hợp đồng', span: true },
  { key: 'contract_date', label: 'Ngày hợp đồng', hint: 'dd/mm/yyyy' },
  { key: 'end_date', label: 'Ngày kết thúc', hint: 'dd/mm/yyyy hoặc “vô hạn”' },
  { key: 'manager', label: 'Người phụ trách' },
  { key: 'status', label: 'Tình trạng' },
  { key: 'contract_machines', label: 'Máy lắp theo hợp đồng', span: true, long: true },
  { key: 'doc_note', label: 'Phiếu bảo hành, phụ lục', span: true, long: true },
  { key: 'note', label: 'Ghi chú', span: true, long: true },
  { key: 'acct_note', label: 'Ghi chú kế toán', span: true, long: true },
];

// "Thu hồi" thì dự án không còn bị nhắc bảo trì và hạn hợp đồng.
const STATUSES = ['Đang lắp', 'Thu hồi'];

export function ProjectForm({ project, onClose }: { project?: Project; onClose: () => void }) {
  const { data, save } = useWorkbook();
  const [p, setP] = useState<Fields>(project ?? EMPTY);
  const [stt, setStt] = useState(() => String((project ? project.stt : nextStt(data.projects)) ?? ''));
  const same = data.projects.filter((x) => x.id !== project?.id && x.stt !== null && x.stt === Number(stt));
  return (
    <Drawer title={project ? `Sửa dự án ${project.code}` : 'Thêm dự án'} onClose={onClose}>
      <form
        className="drawer-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const body = { ...Object.fromEntries(FIELDS.map((f) => [f.key, p[f.key]])), stt: stt === '' ? null : Number(stt) };
          const ok = project
            ? await save(`/projects/${project.id}`, 'PUT', body, 'Đã lưu thay đổi.')
            : await save('/projects', 'POST', body, `Đã thêm dự án ${p.code}.`);
          if (ok) onClose();
        }}
      >
        <div className="drawer-body">
        <div className="form-grid">
          <label className="field">
            <span>STT</span>
            <input inputMode="numeric" maxLength={5} value={stt} onChange={(e) => setStt(e.target.value.replace(/\D/g, ''))} />
            {same.length > 0 && (
              <small className="sub">
                Chung số với {same[0].code}
                {same.length > 1 && ` và ${same.length - 1} dự án khác`}
              </small>
            )}
          </label>
          {FIELDS.map((f) => {
            if (f.key === 'manager') {
              return <PersonField key={f.key} label={f.label} role="manager" value={p.manager} onChange={(manager) => setP({ ...p, manager })} />;
            }
            if (f.key === 'status') {
              return (
                <label key={f.key} className="field">
                  <span>{f.label}</span>
                  <select value={p.status} onChange={(e) => setP({ ...p, status: e.target.value })}>
                    <option value="">Chưa ghi</option>
                    {[...new Set([...STATUSES, ...data.projects.map((x) => x.status), p.status])].filter(Boolean).map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              );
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
