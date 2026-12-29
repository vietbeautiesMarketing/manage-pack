import { useMemo, useState } from 'react';
import { monthStatus, unserviced } from '../../shared/calc.ts';
import type { Project, Visit } from '../../shared/types.ts';
import { isCount, today, viDate, viMonth } from '../format.ts';
import { useWorkbook } from '../store.tsx';
import { Drawer } from './Drawer.tsx';
import { ProjectName } from './Name.tsx';
import { PersonField } from './PersonField.tsx';
import { TypePicker } from './Picker.tsx';
import { LeftAfter } from './Serviced.tsx';

interface Counts {
  done: string;
  counted: string;
}

export function VisitForm({ project, visit, onClose }: { project: Project; visit?: Visit; onClose: () => void }) {
  const { data, types, save } = useWorkbook();
  const [date, setDate] = useState(visit?.date ?? today());
  const [technician, setTechnician] = useState(visit?.technician ?? '');
  const [ref, setRef] = useState(visit?.ref ?? '');
  const [note, setNote] = useState(visit?.note ?? '');
  const month = date.slice(0, 7);
  // Tình hình trong tháng nếu chưa tính lần đang ghi.
  const status = useMemo(
    () => monthStatus(data.journal, data.visits.filter((v) => v.id !== visit?.id), month)(project.id),
    [data, month, project.id, visit?.id],
  );
  // Mở ra là điền sẵn "làm hết số máy còn lại"; làm ít hơn thì sửa số.
  const [lines, setLines] = useState<Record<number, Counts>>(() => {
    const whole = !visit?.lines.some((l) => l.done !== null);
    const out: Record<number, Counts> = {};
    for (const id of status.book.keys()) out[id] = { done: String(whole ? (status.left.get(id) ?? 0) : 0), counted: '' };
    for (const l of visit?.lines ?? []) {
      out[l.type_id] = { done: l.done === null ? (out[l.type_id]?.done ?? '0') : String(l.done), counted: l.counted === null ? '' : String(l.counted) };
    }
    return out;
  });
  const [error, setError] = useState('');
  const ids = data.types.filter((t) => t.id in lines).map((t) => t.id);
  const patch = (id: number, change: Partial<Counts>) => setLines((all) => ({ ...all, [id]: { ...all[id], ...change } }));

  const entered = ids.map((id) => ({
    type_id: id,
    done: isCount(lines[id].done) ? Number(lines[id].done) : 0,
    counted: isCount(lines[id].counted) ? Number(lines[id].counted) : null,
  }));
  const over = entered.filter((l) => status.book.has(l.type_id) && l.done > (status.left.get(l.type_id) ?? 0)).map((l) => types.get(l.type_id)?.code ?? '');

  return (
    <Drawer title={visit ? 'Sửa lần bảo trì' : 'Ghi lần bảo trì'} onClose={onClose}>
      <form
        className="drawer-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (ids.some((id) => [lines[id].done, lines[id].counted].some((n) => n.trim() && !isCount(n)))) {
            return setError('Số máy phải là số nguyên, từ 0 trở lên.');
          }
          setError('');
          const body = { date, project_id: project.id, technician, ref, note, lines: entered };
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
            <PersonField label="Kỹ thuật viên" role="technician" value={technician} onChange={setTechnician} />
          </div>
          <fieldset className="counts">
            <legend>Số máy</legend>
            {status.visits.length > 0 && (
              <p className="muted">
                Trong {viMonth(month)} đã ghé {status.visits.length} lần{status.total > 0 && `, trước lần này còn ${status.remaining} máy chưa làm`}.
              </p>
            )}
            {ids.length > 0 ? (
              <table className="grid count-grid">
                <thead>
                  <tr>
                    <th>Loại máy</th>
                    <th className="num">Theo sổ</th>
                    <th>Đã bảo trì</th>
                    <th>Đếm được</th>
                  </tr>
                </thead>
                <tbody>
                  {ids.map((id) => {
                    const code = types.get(id)?.code;
                    return (
                      <tr key={id}>
                        <td className="strong" title={types.get(id)?.name}>
                          {code}
                        </td>
                        <td className="num">{status.book.get(id) ?? 0}</td>
                        <td>
                          <input
                            className="qty"
                            inputMode="numeric"
                            aria-label={`Số máy ${code} đã bảo trì`}
                            value={lines[id].done}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => patch(id, { done: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            className="qty"
                            inputMode="numeric"
                            aria-label={`Số máy ${code} đếm được`}
                            placeholder="Không đếm"
                            value={lines[id].counted}
                            onChange={(e) => patch(id, { counted: e.target.value })}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="muted">Sổ chưa có số máy của dự án này nên chỉ ghi ngày bảo trì. Muốn ghi số máy thì chọn loại máy bên dưới.</p>
            )}
            {status.total > 0 && <LeftAfter left={unserviced(status.left, [{ lines: entered }])} over={over} />}
            <TypePicker
              label="Thêm loại máy khác"
              hideLabel
              types={data.types.filter((t) => !(t.id in lines))}
              value={null}
              onChange={(id) => id && setLines({ ...lines, [id]: { done: '1', counted: '' } })}
            />
          </fieldset>
          <div className="form-grid">
            <label className="field">
              <span>Mã phiếu</span>
              <input maxLength={200} value={ref} onChange={(e) => setRef(e.target.value)} />
            </label>
            <label className="field">
              <span>Tình trạng / Ghi chú</span>
              <input maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
          </div>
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
