import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { balances, bookedAt, sum } from '../../shared/calc.ts';
import type { Project, Visit } from '../../shared/types.ts';
import { TypePicker } from '../components/Picker.tsx';
import { MonthPicker } from '../components/MonthPicker.tsx';
import { Segments } from '../components/Segments.tsx';
import { ago, matches, pad, plusMinus, thisMonth, today, viDate, viMonth } from '../format.ts';
import { useUi, useWorkbook } from '../store.tsx';
import type { VisitDraft } from '../store.tsx';

export function BaoTri({ project }: { project?: Project }) {
  const { data } = useWorkbook();
  const technicians = useMemo(() => [...new Set(data.visits.map((v) => v.technician).filter(Boolean))].sort(), [data.visits]);
  return (
    <>
      <datalist id="technicians">
        {technicians.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      {project ? <OneProject project={project} /> : <MonthSheet />}
    </>
  );
}

/* Một dự án: tất cả ngày đã bảo trì */

function OneProject({ project }: { project: Project }) {
  const { data, types, save } = useWorkbook();
  const ui = useUi();
  const [form, setForm] = useState<'new' | Visit | null>(null);
  const visits = data.visits.filter((v) => v.project_id === project.id);

  const remove = async (v: Visit) => {
    const ok = await ui.confirm({
      title: `Xóa lần bảo trì ngày ${viDate(v.date)}?`,
      message: 'Xóa rồi không lấy lại được.',
      action: 'Xóa lần này',
      danger: true,
    });
    if (ok) await save(`/visits/${v.id}`, 'DELETE', undefined, 'Đã xóa lần bảo trì.');
  };

  return (
    <>
      <div className="sheet-head">
        <h1>Các ngày đã bảo trì {project.code}</h1>
        {!form && (
          <button type="button" className="btn btn-main" onClick={() => setForm('new')}>
            Ghi lần bảo trì
          </button>
        )}
        {visits[0] && (
          <p className="muted">
            {visits.length} lần, gần nhất {ago(visits[0].date)}
          </p>
        )}
      </div>
      {form && (
        <VisitForm key={form === 'new' ? 'new' : form.id} project={project} visit={form === 'new' ? undefined : form} onClose={() => setForm(null)} />
      )}
      {visits.length ? (
        <table className="grid">
          <thead>
            <tr>
              <th>Ngày bảo trì</th>
              <th className="wide">Máy đếm được</th>
              <th className="num">Tổng đếm</th>
              <th className="num">Theo sổ</th>
              <th className="num">Chênh lệch</th>
              <th>Kỹ thuật viên</th>
              <th>Mã phiếu</th>
              <th className="wide">Tình trạng / Ghi chú</th>
              <th>
                <span className="sr-only">Sửa, xóa</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visits.map((v) => {
              const book = bookedAt(data.journal, project.id, v.date);
              const counted = v.lines.reduce((a, l) => a + l.counted, 0);
              const expected = book && v.lines.reduce((a, l) => a + (book.get(l.type_id) ?? 0), 0);
              const diff = v.lines.length && expected !== null ? counted - expected : null;
              return (
                <tr key={v.id}>
                  <td className="nowrap strong">{viDate(v.date)}</td>
                  <td>
                    {v.lines.length ? (
                      v.lines.map((l) => {
                        const off = book ? l.counted - (book.get(l.type_id) ?? 0) : 0;
                        return (
                          <span key={l.type_id} className={`chip ${off ? 'chip-bad' : ''}`}>
                            {l.counted} {types.get(l.type_id)?.code}
                            {off ? ` (${plusMinus(off)})` : ''}
                          </span>
                        );
                      })
                    ) : (
                      <span className="muted">Không ghi số máy</span>
                    )}
                  </td>
                  <td className="num">{v.lines.length ? counted : ''}</td>
                  <td className="num">{v.lines.length && expected !== null ? expected : ''}</td>
                  <td className={`num strong ${diff ? 'bad' : ''}`}>{diff === null ? '' : plusMinus(diff)}</td>
                  <td>{v.technician}</td>
                  <td>{v.ref}</td>
                  <td className="pre">{v.note}</td>
                  <td className="row-actions">
                    <button type="button" className="btn-text" onClick={() => setForm(v)}>
                      Sửa
                    </button>
                    <button type="button" className="btn-text" onClick={() => void remove(v)}>
                      Xóa
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="empty">Dự án này chưa ghi lần bảo trì nào.</p>
      )}
    </>
  );
}

function VisitForm({ project, visit, onClose }: { project: Project; visit?: Visit; onClose: () => void }) {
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
    <form
      className="panel"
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
      <div className="row">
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
        <label className="field grow">
          <span>Tình trạng / Ghi chú</span>
          <input maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      <fieldset className="counts">
        <legend>Số máy kỹ thuật đếm được (để trống nếu không đếm)</legend>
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
      <div className="row">
        <button className="btn btn-main">{visit ? 'Lưu thay đổi' : 'Ghi lần bảo trì'}</button>
        <button type="button" className="btn" onClick={onClose}>
          Đóng
        </button>
      </div>
    </form>
  );
}

function Technician({ value, onChange, label }: { value: string; onChange: (v: string) => void; label?: string }) {
  return <input list="technicians" maxLength={200} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />;
}

/* Cả phòng trong một tháng: gõ ngày cho từng dự án rồi lưu một lần */

const FILTERS = ['Tất cả', 'Chưa bảo trì', 'Đã bảo trì'] as const;
const NO_DRAFT: VisitDraft = { date: '', technician: '', note: '' };

function MonthSheet() {
  const { data, dept, drafts, setDrafts, save } = useWorkbook();
  const [month, setMonth] = useState(thisMonth());
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('Tất cả');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);

  const [y, m] = month.split('-').map(Number);
  const lastDay = `${month}-${pad(new Date(y, m, 0).getDate())}`;

  const rows = useMemo(() => {
    const at = balances(data.journal);
    return data.projects
      .map((p) => {
        const visits = data.visits.filter((v) => v.project_id === p.id);
        return {
          p,
          machines: sum(at.get(`p:${p.id}`)),
          inMonth: visits.filter((v) => v.date.startsWith(month)).reverse(),
          before: visits.find((v) => v.date < `${month}-01`),
        };
      })
      .filter((r) => r.machines > 0 || r.inMonth.length > 0);
  }, [data, month]);

  const done = rows.filter((r) => r.inMonth.length).length;
  const shown = rows.filter(
    (r) =>
      (filter === 'Tất cả' || (filter === 'Đã bảo trì') === r.inMonth.length > 0) &&
      (!query || matches(`${r.p.code} ${r.p.name} ${r.p.address}`, query)),
  );

  const known = new Set(data.projects.map((p) => p.id));
  const pending = Object.entries(drafts).filter(([key, d]) => {
    const [mo, id] = key.split('|');
    return mo === month && d.date && known.has(Number(id));
  });
  const patch = (id: number, change: Partial<VisitDraft>) =>
    setDrafts((all) => ({ ...all, [`${month}|${id}`]: { ...NO_DRAFT, ...all[`${month}|${id}`], ...change } }));

  const outOfMonth = pending.some(([, d]) => !d.date.startsWith(month));

  async function saveAll() {
    setBusy(true);
    const ok = await save(
      '/visits',
      'POST',
      { visits: pending.map(([key, d]) => ({ ...d, project_id: Number(key.split('|')[1]) })) },
      `Đã lưu ${pending.length} lần bảo trì.`,
    );
    if (ok) setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([k]) => !k.startsWith(`${month}|`))));
    setBusy(false);
  }

  return (
    <>
      <div className="sheet-head">
        <h1>Bảo trì {viMonth(month)}</h1>
        <MonthPicker value={month} onChange={setMonth} />
        <Segments label="Lọc" options={FILTERS} value={filter} onChange={setFilter} />
        <input className="search" type="search" aria-label="Lọc danh sách" placeholder="Lọc theo mã, tên, địa chỉ" value={query} onChange={(e) => setQuery(e.target.value)} />
        <p className="muted">
          Đã bảo trì {done}/{rows.length} dự án đang có máy
        </p>
      </div>
      {shown.length ? (
        <table className="grid">
          <thead>
            <tr>
              <th className="pin1">Mã dự án</th>
              <th className="wide">Tên dự án</th>
              <th className="num">Số máy</th>
              <th>Lần trước</th>
              <th>Đã ghi trong tháng</th>
              <th>Ngày bảo trì</th>
              <th>Kỹ thuật viên</th>
              <th>Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ p, machines, inMonth, before }) => {
              const d = drafts[`${month}|${p.id}`] ?? NO_DRAFT;
              return (
                <tr key={p.id}>
                  <td className="pin1 nowrap">
                    <Link to={`/${dept}/bao-tri?da=${p.id}`}>{p.code}</Link>
                  </td>
                  <td title={p.address}>{p.name}</td>
                  <td className="num">{machines}</td>
                  <td className="nowrap">{before ? viDate(before.date) : <span className="muted">Chưa có</span>}</td>
                  <td className="nowrap act-in">{inMonth.map((v) => viDate(v.date).slice(0, 5)).join(', ')}</td>
                  <td className="cell-input">
                    <input
                      type="date"
                      aria-label={`Ngày bảo trì ${p.code}`}
                      min={`${month}-01`}
                      max={lastDay}
                      value={d.date}
                      onChange={(e) => patch(p.id, { date: e.target.value })}
                    />
                  </td>
                  <td className="cell-input">
                    <Technician label={`Kỹ thuật viên ${p.code}`} value={d.technician} onChange={(technician) => patch(p.id, { technician })} />
                  </td>
                  <td className="cell-input">
                    <input aria-label={`Ghi chú ${p.code}`} maxLength={2000} value={d.note} onChange={(e) => patch(p.id, { note: e.target.value })} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="empty">Không có dự án nào khớp bộ lọc.</p>
      )}
      {pending.length > 0 && (
        <div className="savebar">
          <span>{outOfMonth ? `Có ngày không nằm trong ${viMonth(month)}. Sửa lại trước khi lưu.` : `${pending.length} dự án đã gõ ngày, chưa lưu.`}</span>
          <button type="button" className="btn btn-main" disabled={busy || outOfMonth} onClick={() => void saveAll()}>
            {busy ? 'Đang lưu…' : `Lưu ${pending.length} lần bảo trì`}
          </button>
        </div>
      )}
    </>
  );
}
