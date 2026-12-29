import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { balances, sum } from '../../shared/calc.ts';
import type { Project } from '../../shared/types.ts';
import { Dialog } from '../components/Dialog.tsx';
import { matches, viDate } from '../format.ts';
import { useUi, useWorkbook } from '../store.tsx';

const EMPTY: Omit<Project, 'id'> = {
  code: '', name: '', address: '', contract_no: '', contract_date: '', end_date: '', manager: '', status: '',
  contract_machines: '', doc_note: '', note: '', acct_note: '',
};

export function DuAn() {
  const { data, dept, save } = useWorkbook();
  const ui = useUi();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Project | 'new' | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const at = useMemo(() => balances(data.journal), [data.journal]);
  const rows = data.projects.filter(
    (p) => !query || matches(`${p.code} ${p.name} ${p.address} ${p.contract_no} ${p.manager} ${p.status} ${p.note}`, query),
  );

  const remove = async (p: Project) => {
    const n = sum(at.get(`p:${p.id}`));
    const ok = await ui.confirm({
      title: `Xóa dự án ${p.code}?`,
      message: `${p.name}. ${n ? `Dự án còn ${n} máy, số này sẽ không còn tính trong Tổng hợp. ` : ''}Nhật ký và bảo trì được giữ lại, có thể khôi phục trong mục “Dự án đã xóa”.`,
      action: 'Xóa dự án',
      danger: true,
    });
    if (ok) await save(`/projects/${p.id}`, 'DELETE', undefined, `Đã xóa dự án ${p.code}.`);
  };

  return (
    <>
      <div className="sheet-head">
        <h1>Danh mục {data.projects.length} dự án</h1>
        <button type="button" className="btn btn-main" onClick={() => setEditing('new')}>
          Thêm dự án
        </button>
        <input className="search" type="search" aria-label="Tìm dự án" placeholder="Tìm mã, tên, địa chỉ, hợp đồng" value={query} onChange={(e) => setQuery(e.target.value)} />
        {data.deletedProjects.length > 0 && (
          <button type="button" className="btn-text" aria-expanded={showDeleted} onClick={() => setShowDeleted(!showDeleted)}>
            Dự án đã xóa ({data.deletedProjects.length})
          </button>
        )}
      </div>
      {showDeleted && data.deletedProjects.length > 0 && (
        <ul className="panel deleted">
          {data.deletedProjects.map((p) => (
            <li key={p.id}>
              <span>
                <b>{p.code}</b> {p.name} <span className="muted">xóa ngày {viDate(p.deleted_at.slice(0, 10))}</span>
              </span>
              <button type="button" className="btn" onClick={() => void save(`/projects/${p.id}/restore`, 'POST', {}, `Đã khôi phục ${p.code}.`)}>
                Khôi phục
              </button>
            </li>
          ))}
        </ul>
      )}
      {rows.length ? (
        <table className="grid projects">
          <thead>
            <tr>
              <th className="pin1">Mã dự án</th>
              <th className="wide">Tên dự án</th>
              <th className="num">Số máy</th>
              <th className="wide">Địa chỉ</th>
              <th>Số hợp đồng</th>
              <th>Ngày hợp đồng</th>
              <th>Ngày kết thúc</th>
              <th>Người phụ trách</th>
              <th>Tình trạng</th>
              <th className="wide">Ghi chú</th>
              <th>
                <span className="sr-only">Sửa, xóa</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td className="pin1 nowrap">
                  <Link to={`/${dept}/tong-hop?da=${p.id}`}>{p.code}</Link>
                </td>
                <td>{p.name}</td>
                <td className="num">{sum(at.get(`p:${p.id}`))}</td>
                <td>{p.address}</td>
                <td>{p.contract_no}</td>
                <td className="pre">{p.contract_date}</td>
                <td className="pre">{p.end_date}</td>
                <td>{p.manager}</td>
                <td className="nowrap">{p.status}</td>
                <td className="pre">{p.note}</td>
                <td className="row-actions">
                  <button type="button" className="btn-text" onClick={() => setEditing(p)}>
                    Sửa
                  </button>
                  <button type="button" className="btn-text" onClick={() => void remove(p)}>
                    Xóa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="empty">{query ? `Không có dự án nào khớp “${query}”.` : 'Chưa có dự án nào. Bấm “Thêm dự án” để bắt đầu.'}</p>
      )}
      {editing && <ProjectForm project={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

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

function ProjectForm({ project, onClose }: { project?: Project; onClose: () => void }) {
  const { save } = useWorkbook();
  const [p, setP] = useState<Omit<Project, 'id'>>(project ?? EMPTY);
  return (
    <Dialog title={project ? `Sửa dự án ${project.code}` : 'Thêm dự án'} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const body = Object.fromEntries(FIELDS.map((f) => [f.key, p[f.key]]));
          const ok = project
            ? await save(`/projects/${project.id}`, 'PUT', body, 'Đã lưu thay đổi.')
            : await save('/projects', 'POST', body, `Đã thêm dự án ${p.code}.`);
          if (ok) onClose();
        }}
      >
        <div className="form-grid">
          {FIELDS.map((f) => {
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
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>
            Quay lại
          </button>
          <button className="btn btn-main">{project ? 'Lưu thay đổi' : 'Thêm dự án'}</button>
        </div>
      </form>
    </Dialog>
  );
}
