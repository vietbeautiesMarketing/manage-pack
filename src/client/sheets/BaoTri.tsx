import { Fragment, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { bookedAt, monthStatus, sum, unserviced } from '../../shared/calc.ts';
import type { Project, Visit } from '../../shared/types.ts';
import { Icon } from '../components/Icon.tsx';
import { MonthPicker } from '../components/MonthPicker.tsx';
import { ProjectCell } from '../components/Name.tsx';
import { Segments } from '../components/Segments.tsx';
import { PersonField } from '../components/PersonField.tsx';
import { LeftAfter, Serviced, useMachineList } from '../components/Serviced.tsx';
import { ago, isCount, isRetired, matches, pad, plusMinus, thisMonth, today, viDate, viMonth } from '../format.ts';
import { useOpenPanel } from '../panels.tsx';
import { useUi, useWorkbook } from '../store.tsx';
import type { VisitDraft } from '../store.tsx';

export function BaoTri({ project }: { project?: Project }) {
  return project ? <OneProject project={project} /> : <MonthSheet />;
}

/* Một dự án: tất cả ngày đã bảo trì */

function OneProject({ project }: { project: Project }) {
  const { data, types, service, save } = useWorkbook();
  const ui = useUi();
  const openPanel = useOpenPanel();
  const list = useMachineList();
  const visits = data.visits.filter((v) => v.project_id === project.id);
  const now = service(project.id);
  // Cột chưa có số nào thì không chiếm chỗ.
  const hasDone = visits.some((v) => v.lines.some((l) => l.done !== null));
  const hasCounted = visits.some((v) => v.lines.some((l) => l.counted !== null));

  /** Máy còn sót ngay sau lần ghé này, cộng các lần trước đó trong cùng tháng. */
  const leftAt = (v: Visit) =>
    unserviced(
      bookedAt(data.journal, project.id, v.date),
      visits.filter((x) => x.date.slice(0, 7) === v.date.slice(0, 7) && (x.date < v.date || (x.date === v.date && x.id <= v.id))),
    );

  // Lần ghé có ghi số máy nhưng tới ngày đó sổ chưa có dòng nào: không có số để so.
  const noBook = visits.filter((v) => v.lines.length > 0 && !bookedAt(data.journal, project.id, v.date)).at(-1);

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
      {now.total > 0 && (
        <div className={`month-note ${now.remaining ? 'some' : ''}`}>
          <b>{now.remaining ? `Còn ${now.remaining} máy chưa bảo trì ${viMonth(thisMonth())}` : `Đã bảo trì đủ ${now.total} máy ${viMonth(thisMonth())}`}</b>
          {now.remaining > 0 && (
            <span>
              Đã làm {now.total - now.remaining} trong {now.total} máy. Còn {list(now.left)}.
            </span>
          )}
        </div>
      )}
      {noBook && (
        <div className="month-note warn">
          <span>
            <b>Sổ chưa có máy nào của dự án này tính tới ngày {viDate(noBook.date)}</b>, nên chưa so được số máy đếm với sổ. Ghi máy đang lắp vào sổ, ngày lắp từ{' '}
            {viDate(noBook.date)} trở về trước, thì cột “Chênh với sổ” tự có số.
          </span>
          <button type="button" className="btn" onClick={() => openPanel({ kind: 'entry', start: { kind: 'Lắp máy', project_id: project.id } })}>
            <Icon name="plus" size={18} /> Ghi máy vào sổ
          </button>
        </div>
      )}
      {visits.length ? (
        <table className="grid cards">
          <thead>
            <tr>
              <th>Ngày bảo trì</th>
              {hasDone && <th>Máy đã bảo trì</th>}
              {hasDone && <th>Còn lại trong tháng</th>}
              {hasCounted && <th>Máy đếm được</th>}
              {hasCounted && <th className="num">Chênh với sổ</th>}
              <th>Kỹ thuật viên</th>
              <th>Mã phiếu</th>
              <th className="note">Tình trạng / Ghi chú</th>
              <th>
                <span className="sr-only">Sửa, xóa</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visits.map((v) => {
              const book = bookedAt(data.journal, project.id, v.date);
              const done = v.lines.filter((l) => l.done);
              const counted = v.lines.filter((l) => l.counted !== null);
              const off = (l: Visit['lines'][number]) => (book ? l.counted! - (book.get(l.type_id) ?? 0) : 0);
              const diff = counted.reduce((n, l) => n + off(l), 0);
              const left = leftAt(v);
              return (
                <tr key={v.id}>
                  <td className="nowrap strong">{viDate(v.date)}</td>
                  {hasDone && (
                    <td data-label="Đã bảo trì">
                      {done.map((l) => (
                        <span key={l.type_id} className="mc">
                          <b>{l.done}</b> {types.get(l.type_id)?.code}
                        </span>
                      ))}
                      {!done.length && <span className="muted">Không ghi số máy</span>}
                    </td>
                  )}
                  {hasDone && (
                    <td data-label="Còn lại">
                      {sum(left) > 0 ? (
                        <>
                          <span className="tag tag-bad">Còn {sum(left)} máy</span>
                          <span className="sub">{list(left)}</span>
                        </>
                      ) : (
                        done.length > 0 && (book ? sum(book) > 0 && <span className="tag tag-on">Đủ</span> : <span className="muted unbooked">Sổ chưa có máy</span>)
                      )}
                    </td>
                  )}
                  {hasCounted && (
                    <td data-label="Đếm được">
                      {counted.map((l) => (
                        <span key={l.type_id} className={`mc ${off(l) ? 'bad' : ''}`}>
                          <b>{l.counted}</b> {types.get(l.type_id)?.code}
                          {off(l) ? ` (${plusMinus(off(l))})` : ''}
                        </span>
                      ))}
                    </td>
                  )}
                  {hasCounted && (
                    <td className={`num strong ${diff ? 'bad' : ''}`} data-label="Chênh với sổ">
                      {counted.length > 0 && (book ? plusMinus(diff) : <span className="muted unbooked">Sổ chưa có máy</span>)}
                    </td>
                  )}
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

const FILTERS = ['Tất cả', 'Chưa bảo trì', 'Còn sót máy', 'Đã xong'] as const;
const FROM_LINK: Record<string, (typeof FILTERS)[number]> = { chua: 'Chưa bảo trì', sot: 'Còn sót máy' };
const NO_DRAFT: VisitDraft = { date: '', technician: '', note: '', done: {} };

function MonthSheet() {
  const { data, dept, types, drafts, setDrafts, save } = useWorkbook();
  const ui = useUi();
  const [params] = useSearchParams();
  const [month, setMonth] = useState(thisMonth());
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>(FROM_LINK[params.get('loc') ?? ''] ?? 'Tất cả');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  // Điền nhanh: chọn ngày và kỹ thuật viên một lần, rồi đánh dấu từng dự án.
  const [quick, setQuick] = useState<VisitDraft>({ ...NO_DRAFT, date: today() });

  const [y, m] = month.split('-').map(Number);
  const lastDay = `${month}-${pad(new Date(y, m, 0).getDate())}`;

  const rows = useMemo(() => {
    const at = monthStatus(data.journal, data.visits, month);
    return data.projects.map((p) => {
      const status = at(p.id);
      const state = !status.visits.length ? 'Chưa bảo trì' : status.remaining ? 'Còn sót máy' : 'Đã xong';
      return { p, status, state, before: data.visits.find((v) => v.project_id === p.id && v.date < `${month}-01`) };
    });
  }, [data, month]);

  // Dự án đã thu hồi không cần bảo trì nữa nên không tính là còn thiếu.
  const due = rows.filter((r) => r.status.visits.length > 0 || !isRetired(r.p));
  const finished = due.filter((r) => r.state === 'Đã xong').length;
  const partial = due.filter((r) => r.state === 'Còn sót máy');
  const machines = due.reduce((n, r) => n + r.status.total, 0);
  const machinesLeft = due.reduce((n, r) => n + r.status.remaining, 0);
  const shown = rows.filter(
    (r) =>
      (filter === 'Tất cả' || (r.state === filter && due.includes(r))) &&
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
    const { status } = rows.find((r) => r.p.id === id)!;
    const key = `${month}|${id}`;
    if (key in drafts) return setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key)));
    if (!quick.date.startsWith(month)) return ui.toast(`Chọn ngày bảo trì trong ${viMonth(month)} ở ô “Điền nhanh” trước.`, 'error');
    // Điền sẵn "làm hết số máy còn lại"; kỹ thuật làm ít hơn thì sửa số.
    patch(id, { ...quick, done: Object.fromEntries([...status.book.keys()].map((t) => [t, String(status.left.get(t) ?? 0)])) });
  };

  const wrongDate = pending.filter(([, d]) => !d.date.startsWith(month)).length;
  const wrongCount = pending.filter(([, d]) => !Object.values(d.done).every(isCount)).length;
  const warning = wrongDate
    ? `${wrongDate} dự án chưa có ngày đúng trong ${viMonth(month)}. Sửa lại trước khi lưu.`
    : wrongCount
      ? `${wrongCount} dự án có số máy gõ chưa đúng. Nhập số nguyên từ 0 trở lên.`
      : '';

  async function saveAll() {
    setBusy(true);
    const ok = await save(
      '/visits',
      'POST',
      {
        visits: pending.map(([key, d]) => ({
          date: d.date,
          technician: d.technician,
          note: d.note,
          project_id: Number(key.split('|')[1]),
          lines: Object.entries(d.done).map(([type, n]) => ({ type_id: Number(type), done: Number(n) })),
        })),
      },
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
            Xong {finished} trong {due.length} dự án{machines > 0 && `, ${machines - machinesLeft} trong ${machines} máy`}.
          </p>
          <span className="progress" aria-hidden="true">
            <i style={{ width: `${due.length ? (finished / due.length) * 100 : 0}%` }} />
          </span>
          {partial.length > 0 && (
            <button type="button" className="tag tag-bad partial" onClick={() => setFilter('Còn sót máy')}>
              {partial.length} dự án làm chưa hết, còn sót {partial.reduce((n, r) => n + r.status.remaining, 0)} máy
            </button>
          )}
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
        <PersonField label="Kỹ thuật viên" role="technician" value={quick.technician} onChange={(technician) => setQuick({ ...quick, technician })} />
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
              {started && <th>Đã bảo trì</th>}
              <th>Trong tháng</th>
              <th>Lần trước</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ p, status, before }) => {
              const d = drafts[`${month}|${p.id}`];
              const doneNow = Object.entries(d?.done ?? {}).map(([t, n]) => ({ type_id: Number(t), counted: null, done: isCount(n) ? Number(n) : 0 }));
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
                      <td className="serviced">
                        <Serviced status={status} />
                      </td>
                    )}
                    <td className="act-in strong" data-label="Trong tháng">
                      {status.visits.map((v) => viDate(v.date).slice(0, 5)).reverse().join(', ')}
                    </td>
                    <td className="nowrap" data-label="Lần trước">
                      {before ? viDate(before.date) : <span className="muted">Chưa có</span>}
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
                          <PersonField label="Kỹ thuật viên" role="technician" value={d.technician} onChange={(technician) => patch(p.id, { technician })} />
                          <label className="field grow">
                            <span>Ghi chú</span>
                            <input maxLength={2000} value={d.note} onChange={(e) => patch(p.id, { note: e.target.value })} />
                          </label>
                        </div>
                        {doneNow.length > 0 && (
                          <fieldset className="done-now">
                            <legend>Số máy đã làm lần này</legend>
                            {data.types
                              .filter((t) => t.id in d.done)
                              .map((t) => (
                                <label key={t.id}>
                                  <b>{t.code}</b>
                                  <input
                                    className="qty"
                                    inputMode="numeric"
                                    value={d.done[t.id]}
                                    onFocus={(e) => e.target.select()}
                                    onChange={(e) => patch(p.id, { done: { ...d.done, [t.id]: e.target.value } })}
                                  />
                                  <span>/ {status.left.get(t.id) ?? 0} máy</span>
                                </label>
                              ))}
                            <LeftAfter
                              left={unserviced(status.left, [{ lines: doneNow }])}
                              over={doneNow.filter((l) => l.done > (status.left.get(l.type_id) ?? 0)).map((l) => types.get(l.type_id)?.code ?? '')}
                            />
                          </fieldset>
                        )}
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
          <span>{warning || `${pending.length} dự án đã đánh dấu, chưa lưu.`}</span>
          <button type="button" className="btn btn-main" disabled={busy || !!warning} onClick={() => void saveAll()}>
            {busy ? 'Đang lưu…' : `Lưu ${pending.length} lần bảo trì`}
          </button>
        </div>
      )}
    </>
  );
}
