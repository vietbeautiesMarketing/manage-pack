import { Fragment, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { balances, bookedAt, sum } from '../../shared/calc.ts';
import type { Project, Visit } from '../../shared/types.ts';
import { Icon } from '../components/Icon.tsx';
import { MonthPicker } from '../components/MonthPicker.tsx';
import { ProjectCell } from '../components/Name.tsx';
import { Segments } from '../components/Segments.tsx';
import { Technician } from '../components/VisitForm.tsx';
import { ago, isRetired, matches, pad, plusMinus, thisMonth, today, viDate, viMonth } from '../format.ts';
import { useOpenPanel } from '../panels.tsx';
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
  const openPanel = useOpenPanel();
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
        <div className="titles">
          <h1>Các ngày đã bảo trì</h1>
          <p className="muted">{visits[0] ? `${visits.length} lần, gần nhất ${ago(visits[0].date)}.` : 'Chưa có lần nào.'}</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn" onClick={() => openPanel({ kind: 'visit', project })}>
            <Icon name="wrench" size={18} /> Ghi lần bảo trì
          </button>
        </div>
      </div>
      {visits.length ? (
        <table className="grid cards">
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
                          <span key={l.type_id} className={`mc ${off ? 'bad' : ''}`}>
                            <b>{l.counted}</b> {types.get(l.type_id)?.code}
                            {off ? ` (${plusMinus(off)})` : ''}
                          </span>
                        );
                      })
                    ) : (
                      <span className="muted">Không ghi số máy</span>
                    )}
                  </td>
                  <td className="num" data-label="Tổng đếm">{v.lines.length ? counted : ''}</td>
                  <td className="num" data-label="Theo sổ">{v.lines.length && expected !== null ? expected : ''}</td>
                  <td className={`num strong ${diff ? 'bad' : ''}`} data-label="Chênh lệch">{diff === null ? '' : plusMinus(diff)}</td>
                  <td data-label="Kỹ thuật viên">{v.technician}</td>
                  <td data-label="Mã phiếu">{v.ref}</td>
                  <td className="pre">{v.note}</td>
                  <td className="row-actions">
                    <button type="button" onClick={() => openPanel({ kind: 'visit', project, visit: v })}>
                      Sửa
                    </button>
                    <button type="button" className="del" onClick={() => void remove(v)}>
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

/* Cả phòng trong một tháng: gõ ngày cho từng dự án rồi lưu một lần */

const FILTERS = ['Tất cả', 'Chưa bảo trì', 'Đã bảo trì'] as const;
const NO_DRAFT: VisitDraft = { date: '', technician: '', note: '' };

function MonthSheet() {
  const { data, dept, drafts, setDrafts, save } = useWorkbook();
  const ui = useUi();
  const [params] = useSearchParams();
  const [month, setMonth] = useState(thisMonth());
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>(params.get('loc') === 'chua' ? 'Chưa bảo trì' : 'Tất cả');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  // Điền nhanh: chọn ngày và kỹ thuật viên một lần, rồi đánh dấu từng dự án.
  const [quick, setQuick] = useState<VisitDraft>({ ...NO_DRAFT, date: today() });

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
      });
  }, [data, month]);

  const isDone = (r: (typeof rows)[number]) => r.inMonth.length > 0;
  // Dự án đã thu hồi không cần bảo trì nữa nên không tính là còn thiếu.
  const due = rows.filter((r) => isDone(r) || !isRetired(r.p));
  const done = due.filter(isDone).length;
  const shown = rows.filter(
    (r) =>
      (filter === 'Tất cả' || (filter === 'Đã bảo trì' ? isDone(r) : !isDone(r) && !isRetired(r.p))) &&
      (!query || matches(`${r.p.code} ${r.p.name} ${r.p.address}`, query)),
  );

  const known = new Set(data.projects.map((p) => p.id));
  const pending = Object.entries(drafts).filter(([key]) => {
    const [mo, id] = key.split('|');
    return mo === month && known.has(Number(id));
  });
  const patch = (id: number, change: Partial<VisitDraft>) =>
    setDrafts((all) => ({ ...all, [`${month}|${id}`]: { ...NO_DRAFT, ...all[`${month}|${id}`], ...change } }));

  const tick = (id: number) => {
    const key = `${month}|${id}`;
    if (key in drafts) return setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key)));
    if (!quick.date.startsWith(month)) return ui.toast(`Chọn ngày bảo trì trong ${viMonth(month)} ở ô “Điền nhanh” trước.`, 'error');
    patch(id, quick);
  };

  const wrongDate = pending.filter(([, d]) => !d.date.startsWith(month)).length;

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

  const started = data.journal.length > 0;

  return (
    <>
      <div className="sheet-head">
        <div className="titles">
          <h1>Bảo trì {viMonth(month)}</h1>
          <p className="muted">
            Đã bảo trì {done} trong {due.length} dự án.
          </p>
          <span className="progress" aria-hidden="true">
            <i style={{ width: `${due.length ? (done / due.length) * 100 : 0}%` }} />
          </span>
        </div>
        <div className="head-actions">
          <MonthPicker
            value={month}
            onChange={(m) => {
              setMonth(m);
              setQuick((q) => ({ ...q, date: m === thisMonth() ? today() : '' }));
            }}
          />
        </div>
      </div>
      <div className="quick">
        <b>Điền nhanh</b>
        <label className="field">
          <span>Ngày bảo trì</span>
          <input type="date" min={`${month}-01`} max={lastDay} value={quick.date} onChange={(e) => setQuick({ ...quick, date: e.target.value })} />
        </label>
        <label className="field">
          <span>Kỹ thuật viên</span>
          <Technician value={quick.technician} onChange={(technician) => setQuick({ ...quick, technician })} />
        </label>
        <p className="muted">Rồi đánh dấu ô vuông ở từng dự án đã làm. Xong bấm Lưu ở cuối bảng.</p>
      </div>
      <div className="tools">
        <Segments label="Lọc" options={FILTERS} value={filter} onChange={setFilter} />
        <input className="search" type="search" aria-label="Lọc danh sách" placeholder="Lọc theo mã, tên, địa chỉ" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {shown.length ? (
        <table className="grid cards month-sheet">
          <thead>
            <tr>
              <th>
                <span className="sr-only">Đánh dấu đã bảo trì</span>
              </th>
              <th>Mã dự án</th>
              <th className="wide">Dự án</th>
              {started && <th className="num">Số máy</th>}
              <th>Lần trước</th>
              <th>Trong tháng</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ p, machines, inMonth, before }) => {
              const d = drafts[`${month}|${p.id}`];
              return (
                <Fragment key={p.id}>
                  <tr className={d ? 'ticked' : ''}>
                    <td className="tick">
                      <input type="checkbox" aria-label={`Đánh dấu đã bảo trì ${p.code}`} checked={!!d} onChange={() => tick(p.id)} />
                    </td>
                    <td className="nowrap">
                      <Link className="code" to={`/${dept}/bao-tri?da=${p.id}`}>
                        {p.code}
                      </Link>
                    </td>
                    <td>
                      <ProjectCell project={p} />
                      {isRetired(p) && <span className="tag">{p.status}</span>}
                    </td>
                    {started && (
                      <td className={`num ${machines ? '' : 'zero'}`} data-label="Số máy">
                        {machines || '·'}
                      </td>
                    )}
                    <td className="nowrap" data-label="Lần trước">
                      {before ? viDate(before.date) : <span className="muted">Chưa có</span>}
                    </td>
                    <td className="nowrap act-in strong" data-label="Trong tháng">
                      {inMonth.map((v) => viDate(v.date).slice(0, 5)).join(', ')}
                    </td>
                  </tr>
                  {d && (
                    <tr className="ticked entry-row">
                      <td colSpan={started ? 6 : 5}>
                        <div>
                          <label className="field">
                            <span>Ngày bảo trì</span>
                            <input type="date" min={`${month}-01`} max={lastDay} value={d.date} onChange={(e) => patch(p.id, { date: e.target.value })} />
                          </label>
                          <label className="field">
                            <span>Kỹ thuật viên</span>
                            <Technician value={d.technician} onChange={(technician) => patch(p.id, { technician })} />
                          </label>
                          <label className="field grow">
                            <span>Ghi chú</span>
                            <input maxLength={2000} value={d.note} onChange={(e) => patch(p.id, { note: e.target.value })} />
                          </label>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="empty">Không có dự án nào khớp bộ lọc.</p>
      )}
      {pending.length > 0 && (
        <div className="savebar">
          <span>{wrongDate ? `${wrongDate} dự án chưa có ngày đúng trong ${viMonth(month)}. Sửa lại trước khi lưu.` : `${pending.length} dự án đã đánh dấu, chưa lưu.`}</span>
          <button type="button" className="btn btn-main" disabled={busy || wrongDate > 0} onClick={() => void saveAll()}>
            {busy ? 'Đang lưu…' : `Lưu ${pending.length} lần bảo trì`}
          </button>
        </div>
      )}
    </>
  );
}
