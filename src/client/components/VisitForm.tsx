import { useState } from 'react';
import { balances, bookedAt } from '../../shared/calc.ts';
import type { Project, Visit } from '../../shared/types.ts';
import { today, viDate } from '../format.ts';
import { useWorkbook } from '../store.tsx';
import { Drawer } from './Drawer.tsx';
import { ProjectName } from './Name.tsx';
import { TypePicker } from './Picker.tsx';

export function VisitForm({ project, visit, onClose }: { project: Project; visit?: Visit; onClose: () => void }) {
  const { data, types, save } = useWorkbook();
  const [date, setDate] = useState(visit?.date ?? today());
  const [technician, setTechnician] = useState(visit?.technician ?? '');
  const [ref, setRef] = useState(visit?.ref ?? '');
  const [note, setNote] = useState(visit?.note ?? '');
  const book = bookedAt(data.journal, project.id, date);
  // Lần mới: liệt kê sẵn các loại máy theo sổ, số đếm để trống cho kỹ thuật báo về.
  const [counts, setCounts] = useState<Record<number, string>>(() => {
    if (visit) return Object.fromEntries(visit.lines.map((l) => [l.type_id, String(l.counted)]));
    const now = balances(data.journal).get(`p:${project.id}`) ?? new Map<number, number>();
    return Object.fromEntries([...now].filter(([, n]) => n > 0).map(([id]) => [id, '']));
  });
  const [error, setError] = useState('');
  const ids = data.types.filter((t) => t.id in counts).map((t) => t.id);

  return (
    <Drawer title={visit ? 'Sửa lần bảo trì' : 'Ghi lần bảo trì'} onClose={onClose}>
    <form
      className="drawer-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const filled = ids.filter((id) => counts[id].trim() !== '');
        if (filled.some((id) => !/^\d+$/.test(counts[id].trim()))) return setError('Số máy đếm được phải là số nguyên, từ 0 trở lên.');
        const body = {
          date, project_id: project.id, technician, ref, note,
          lines: filled.map((id) => ({ type_id: id, counted: Number(counts[id]) })),
        };
        const ok = visit
          ? await save(`/visits/${visit.id}`, 'PUT', body, 'Đã lưu thay đổi.')
          : await save('/visits', 'POST', { visits: [body] }, `Đã ghi bảo trì ngày ${viDate(date)}.`);
        if (ok) onClose();
      }}
    >
      <div className="drawer-body">
      <p className="drawer-target">
        <b className="code">{project.code}</b> <ProjectName name={project.name} />
      </p>
      <div className="form-grid">
        <label className="field">
          <span>Ngày bảo trì</span>
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          <span>Kỹ thuật viên</span>
          <Technician value={technician} onChange={setTechnician} />
        </label>
        <label className="field">
          <span>Mã phiếu</span>
          <input maxLength={200} value={ref} onChange={(e) => setRef(e.target.value)} />
        </label>
        <label className="field">
          <span>Tình trạng / Ghi chú</span>
          <input maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      <fieldset className="counts">
        <legend>Số máy kỹ thuật đếm được</legend>
        <p className="muted">Để trống nếu lần này không đếm.</p>
        {ids.map((id) => (
          <label key={id} className="count-field">
            <span title={types.get(id)?.name}>{types.get(id)?.code}</span>
            <input className="qty" inputMode="numeric" value={counts[id]} onChange={(e) => setCounts({ ...counts, [id]: e.target.value })} />
            <em>{book ? `sổ ${book.get(id) ?? 0}` : 'sổ chưa có số'}</em>
          </label>
        ))}
        <TypePicker
          label="Thêm loại máy khác"
          hideLabel
          types={data.types.filter((t) => !(t.id in counts))}
          value={null}
          onChange={(id) => id && setCounts({ ...counts, [id]: '' })}
        />
      </fieldset>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      </div>
      <div className="drawer-foot">
        <button className="btn btn-main">{visit ? 'Lưu thay đổi' : 'Ghi lần bảo trì'}</button>
        <button type="button" className="btn" onClick={onClose}>
          Đóng
        </button>
      </div>
    </form>
    </Drawer>
  );
}

/** Ô kỹ thuật viên, gợi ý những người đã từng ghi. */
export function Technician({ value, onChange, label }: { value: string; onChange: (v: string) => void; label?: string }) {
  return <input list="technicians" maxLength={200} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />;
}
