import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { balances, outstanding, sum } from '../../shared/calc.ts';
import { PURPOSES } from '../../shared/types.ts';
import type { Project, Purpose } from '../../shared/types.ts';
import { Icon } from '../components/Icon.tsx';
import { JournalTable } from '../components/JournalTable.tsx';
import { ProjectCell, ProjectName } from '../components/Name.tsx';
import { Serviced } from '../components/Serviced.tsx';
import { Segments } from '../components/Segments.tsx';
import { SortTh, useSort } from '../components/Sort.tsx';
import { ago, contractAlert, isRetired, matches, SOON_DAYS, splitName, missingPapers, thisMonth, viDate, viMonth } from '../format.ts';
import { useOpenPanel } from '../panels.tsx';
import { useWorkbook } from '../store.tsx';

export function TongHop({ project }: { project?: Project }) {
  return project ? <OneProject project={project} /> : <AllProjects />;
}

/* Một dự án: xem hết và làm được mọi việc của dự án đó ở một chỗ */

function OneProject({ project: p }: { project: Project }) {
  const { data, dept, service } = useWorkbook();
  const openPanel = useOpenPanel();
  const now = service(p.id);
  const entries = data.journal.filter((e) => e.project_id === p.id);
  const visits = data.visits.filter((v) => v.project_id === p.id);
  const key = `p:${p.id}`;
  const all = balances(entries).get(key) ?? new Map<number, number>();
  const by = (purpose: Purpose) => balances(entries, purpose).get(key) ?? new Map<number, number>();
  const cols = { lap: by('Đang lắp'), tb: by('Trưng bày'), test: by('Test') };
  const rows = data.types.filter((t) => [all, cols.lap, cols.tb, cols.test].some((m) => m.get(t.id)));
  const alert = contractAlert(p);

  const facts: [string, string | number | null][] = [
    ['STT', p.stt],
    ['Tình trạng', p.status],
    ['Số hợp đồng', p.contract_no],
    ['Ngày hợp đồng', p.contract_date],
    ['Ngày kết thúc', p.end_date],
    ['Người phụ trách', p.manager],
    ['Máy lắp theo hợp đồng', p.contract_machines],
    ['Phiếu bảo hành, phụ lục', p.doc_note],
    ['Ghi chú', p.note],
    ['Ghi chú kế toán', p.acct_note],
  ];

  return (
    <>
      <div className="sheet-head">
        <div className="titles">
          <h1>
            <ProjectName name={p.name} />
          </h1>
          <p className="muted">{p.address || 'Chưa có địa chỉ'}</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn" onClick={() => openPanel({ kind: 'visit', project: p })}>
            <Icon name="wrench" size={18} /> Ghi bảo trì
          </button>
          <button type="button" className="btn" onClick={() => openPanel({ kind: 'project', project: p })}>
            <Icon name="edit" size={18} /> Sửa thông tin
          </button>
        </div>
      </div>
      <div className="project">
        <div className="project-main">
          <section aria-label="Số máy hiện tại">
            <h2>{sum(all) ? `${sum(all)} máy đang ở dự án` : 'Máy đang ở dự án'}</h2>
            {rows.length ? (
              <table className="grid">
                <thead>
                  <tr>
                    <th>Loại máy</th>
                    <th className="num">Tổng</th>
                    <th className="num">Đang lắp</th>
                    <th className="num">Trưng bày</th>
                    <th className="num">Test</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((t) => (
                    <tr key={t.id}>
                      <td className="nowrap strong" title={t.name}>
                        {t.code}
                      </td>
                      <Num n={all.get(t.id) ?? 0} strong />
                      {[cols.lap, cols.tb, cols.test].map((m, i) => (
                        <Num key={i} n={m.get(t.id) ?? 0} />
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="empty">
                {entries.length ? 'Dự án này hiện không giữ máy nào.' : 'Chưa nhập số máy cho dự án này. Khi cần, bấm “Ghi phát sinh” rồi chọn “Lắp máy”.'}
              </p>
            )}
          </section>
          <section aria-label="Thay đổi gần đây">
            <h2>
              Thay đổi gần đây {entries.length > 0 && <Link to={`/${dept}/nhat-ky?da=${p.id}`}>Mở nhật ký ({entries.length} dòng)</Link>}
            </h2>
            <JournalTable entries={entries.slice(0, 5)} history={entries} compact empty="Chưa có lần lắp, thu hồi hay đổi máy nào." />
          </section>
        </div>
        <div className="project-side">
          <section aria-label="Bảo trì">
            <h2>
              Bảo trì {visits.length > 0 && <Link to={`/${dept}/bao-tri?da=${p.id}`}>Mở bảo trì ({visits.length} lần)</Link>}
            </h2>
            {now.total > 0 && (
              <p className="service-now">
                Tháng này: <Serviced status={now} />
              </p>
            )}
            {visits.length ? (
              <ul className="visit-list">
                {visits.slice(0, 4).map((v) => (
                  <li key={v.id}>
                    <b>{viDate(v.date)}</b>
                    <span>{v.technician}</span>
                    <span className="muted">{ago(v.date)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Chưa ghi lần bảo trì nào.</p>
            )}
          </section>
          <section aria-label="Thông tin dự án">
            <h2>Thông tin dự án</h2>
            <dl className="facts">
              {facts
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd className="pre">
                      {v} {k === 'Ngày kết thúc' && alert && <span className={`tag ${alert.over ? 'tag-bad' : 'tag-warn'}`}>{alert.text}</span>}
                    </dd>
                  </div>
                ))}
            </dl>
          </section>
        </div>
      </div>
    </>
  );
}

function Num({ n, strong }: { n: number; strong?: boolean }) {
  return <td className={`num ${n < 0 ? 'bad' : ''} ${n === 0 ? 'zero' : ''} ${strong ? 'strong' : ''}`}>{n || '·'}</td>;
}

/* Cả phòng */

const VIEWS = ['Tất cả', ...PURPOSES] as const;
const LAYOUTS = ['Danh sách', 'Bảng ngang'] as const;
type Layout = (typeof LAYOUTS)[number];
const LAYOUT_KEY = 'miyako-tong-hop-kieu';

interface Row {
  key: string;
  project?: Project;
  name: string;
  at?: Map<number, number>;
  total: number;
}

function AllProjects() {
  const { data, dept, lastVisit, service } = useWorkbook();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const typeId = Number(params.get('may')) || 0;
  const [view, setView] = useState(() => VIEWS.find((v) => v === params.get('nhom')) ?? 'Tất cả');
  const [query, setQuery] = useState('');
  const [onlyHeld, setOnlyHeld] = useState(false);
  const [layout, setLayoutState] = useState<Layout>(() => (localStorage.getItem(LAYOUT_KEY) === 'Bảng ngang' ? 'Bảng ngang' : 'Danh sách'));
  const setLayout = (l: Layout) => {
    setLayoutState(l);
    localStorage.setItem(LAYOUT_KEY, l);
  };
  const started = data.journal.length > 0;

  const everything = useMemo(() => balances(data.journal), [data.journal]);
  const at = useMemo(() => (view === 'Tất cả' ? everything : balances(data.journal, view)), [data.journal, view, everything]);

  const rows = useMemo(() => {
    const inProjects: Row[] = data.projects.map((p) => ({ key: `p:${p.id}`, project: p, name: p.name, total: 0 }));
    const outside: Row[] = [...at.keys()].filter((k) => k.startsWith('x:')).map((k) => ({ key: k, name: k.slice(2), total: 0 }));
    return [...inProjects, ...outside]
      .map((r) => ({ ...r, at: at.get(r.key), total: sum(at.get(r.key)) }))
      .filter((r) => (!onlyHeld && (r.project || r.total)) || [...(r.at?.values() ?? [])].some(Boolean))
      .filter((r) => !typeId || r.at?.get(typeId))
      .filter((r) => !query || matches(`${r.project?.code ?? ''} ${r.name} ${r.project?.address ?? ''}`, query));
  }, [data.projects, at, query, onlyHeld, typeId]);

  const by = useSort<Row>(
    {
      code: (r) => r.project?.code ?? '',
      name: (r) => splitName(r.name)[1],
      total: (r) => r.total,
      visit: (r) => (r.project && lastVisit.get(r.project.id)?.date) || '',
    },
    { total: -1, visit: -1 },
  );
  const sorted = by.apply(rows);
  const used = data.types.filter((t) => [...everything.values()].some((m) => m.get(t.id)));
  const types = data.types.filter((t) => rows.some((r) => r.at?.get(t.id)));
  const total = [...everything.values()].reduce((a, m) => a + sum(m), 0);
  const places = [...everything.values()].filter((m) => sum(m) > 0).length;
  const hasContract = data.projects.some((p) => p.contract_no);

  return (
    <>
      <div className="sheet-head">
        <div className="titles">
          <h1>Tổng hợp máy</h1>
          <p className="muted">
            {started
              ? `${total} máy đang ở ${places} nơi, trong tổng số ${data.projects.length} dự án.`
              : `${data.projects.length} dự án, chưa nhập số máy. Khi cần, bấm “Ghi phát sinh” rồi chọn “Lắp máy”.`}
          </p>
        </div>
        {started && <Segments label="Kiểu bảng" options={LAYOUTS} value={layout} onChange={setLayout} />}
      </div>
      <Attention />
      <div className="tools">
        <input className="search" type="search" aria-label="Lọc bảng" placeholder="Lọc bảng theo mã, tên, địa chỉ" value={query} onChange={(e) => setQuery(e.target.value)} />
        {started && (
          <>
            <Segments label="Máy dùng để" options={VIEWS} value={view} onChange={setView} />
            <select aria-label="Loại máy" value={typeId} onChange={(e) => setParams(Number(e.target.value) ? { may: e.target.value } : {}, { replace: true })}>
              <option value={0}>Mọi loại máy</option>
              {used.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code}
                </option>
              ))}
            </select>
            <label className="check">
              <input type="checkbox" checked={onlyHeld} onChange={(e) => setOnlyHeld(e.target.checked)} />
              Chỉ nơi đang có máy
            </label>
          </>
        )}
      </div>
      {!rows.length ? (
        <p className="empty">Không có dự án nào khớp bộ lọc.</p>
      ) : started && layout === 'Bảng ngang' ? (
        <table className="grid matrix">
          <thead>
            <tr>
              <th className="pin0 stt">STT</th>
              <SortTh id="code" by={by} className="pin1">
                Mã dự án
              </SortTh>
              <SortTh id="name" by={by} className="pin2">
                Tên dự án
              </SortTh>
              <SortTh id="total" by={by} className="num">
                Tổng
              </SortTh>
              {types.map((t) => (
                <th key={t.id} className="num" title={t.name}>
                  {t.code}
                </th>
              ))}
            </tr>
            <tr className="totals">
              <th className="pin0" />
              <th className="pin1">{rows.length} dòng</th>
              <th className="pin2">Tổng số máy</th>
              <th className="num">{rows.reduce((a, r) => a + r.total, 0)}</th>
              {types.map((t) => (
                <th key={t.id} className="num">
                  {rows.reduce((a, r) => a + (r.at?.get(t.id) ?? 0), 0)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.key}>
                <td className="pin0 stt">{r.project?.stt}</td>
                <td className="pin1 nowrap">
                  <Code row={r} />
                </td>
                <td className="pin2" title={r.project?.address}>
                  <ProjectName name={r.name} />
                </td>
                <Num n={r.total} strong />
                {types.map((t) => (
                  <Num key={t.id} n={r.at?.get(t.id) ?? 0} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <table className="grid cards">
          <thead>
            <tr>
              <th className="stt">STT</th>
              <SortTh id="code" by={by}>
                Mã dự án
              </SortTh>
              <SortTh id="name" by={by} className="wide">
                Dự án
              </SortTh>
              {hasContract && <th>Số hợp đồng</th>}
              {started && <th>Máy đang có</th>}
              {started && (
                <SortTh id="total" by={by} className="num">
                  Tổng
                </SortTh>
              )}
              <SortTh id="visit" by={by}>
                Bảo trì gần nhất
              </SortTh>
              <th>Tình trạng</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => {
              const visit = r.project && lastVisit.get(r.project.id);
              const now = r.project && service(r.project.id);
              return (
                <tr
                  key={r.key}
                  className={r.project ? 'row-link' : ''}
                  onClick={(e) => {
                    if (r.project && !(e.target as Element).closest('a, button') && !getSelection()?.toString()) navigate(`/${dept}/tong-hop?da=${r.project.id}`);
                  }}
                >
                  <td className="stt">{r.project?.stt}</td>
                  <td className="nowrap">
                    <Code row={r} />
                  </td>
                  <td>{r.project ? <ProjectCell project={r.project} /> : r.name}</td>
                  {hasContract && (
                    <td className="contract-no" data-label="Số hợp đồng">
                      {r.project?.contract_no}
                    </td>
                  )}
                  {started && (
                    <td className="machines">
                      {types
                        .filter((t) => r.at?.get(t.id))
                        .map((t) => (
                          <span key={t.id} className={`mc ${r.at!.get(t.id)! < 0 ? 'bad' : ''}`} title={t.name}>
                            <b>{r.at!.get(t.id)}</b> {t.code}
                          </span>
                        ))}
                    </td>
                  )}
                  {started && (
                    <td className={`num strong big ${r.total < 0 ? 'bad' : ''} ${r.total ? '' : 'zero'}`} data-label="Tổng">
                      {r.total || '·'}
                    </td>
                  )}
                  <td className="nowrap" data-label="Bảo trì">
                    {visit ? (
                      <>
                        {viDate(visit.date)} <span className="sub">{ago(visit.date)}</span>
                        {now!.visits.length > 0 && now!.remaining > 0 && <span className="tag tag-bad">Còn {now!.remaining} máy</span>}
                      </>
                    ) : (
                      <span className="muted">Chưa có</span>
                    )}
                  </td>
                  <td className="nowrap stack">{r.project && <Status project={r.project} />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}

function Code({ row }: { row: Row }) {
  const { dept } = useWorkbook();
  return row.project ? (
    <Link className="code" to={`/${dept}/tong-hop?da=${row.project.id}`}>
      {row.project.code}
    </Link>
  ) : (
    <span className="muted">Ngoài dự án</span>
  );
}

export function Status({ project: p }: { project: Project }) {
  const openPanel = useOpenPanel();
  const alert = contractAlert(p);
  return (
    <>
      {p.status ? (
        <span className={`tag ${isRetired(p) ? '' : 'tag-on'}`}>{p.status}</span>
      ) : (
        <button type="button" className="tag tag-unset" title={`Ghi tình trạng cho ${p.code}`} onClick={() => openPanel({ kind: 'project', project: p })}>
          Chưa ghi<span> tình trạng</span>
        </button>
      )}
      {alert && <span className={`tag ${alert.over ? 'tag-bad' : 'tag-warn'}`}>Hợp đồng {alert.text}</span>}
    </>
  );
}

/** Những việc đang chờ, bấm vào là tới đúng danh sách. Không có việc nào thì không hiện. */
function Attention() {
  const { data, dept, service } = useWorkbook();
  const month = thisMonth();
  const status = data.projects.map((p) => ({ p, s: service(p.id) }));
  const notVisited = status.filter(({ p, s }) => !isRetired(p) && !s.visits.length).length;
  const missed = status.filter(({ s }) => s.visits.length).reduce((n, { s }) => n + s.remaining, 0);
  const alerts = data.projects.map(contractAlert).filter((a) => a !== null);
  const over = alerts.filter((a) => a.over).length;
  const loan = [...outstanding(data.journal, 'Trưng bày'), ...outstanding(data.journal, 'Test')].reduce((a, r) => a + r.qty, 0);
  const items = [
    { n: notVisited, text: `dự án chưa ghi bảo trì ${viMonth(month)}`, to: 'bao-tri?loc=chua' },
    { n: missed, text: 'máy còn sót ở dự án đã ghé bảo trì', to: 'bao-tri?loc=sot' },
    { n: missingPapers(data.journal), text: 'giấy tờ chưa có', to: 'nhat-ky?loc=giay-to' },
    { n: over, text: 'hợp đồng đã quá ngày kết thúc', to: 'du-an?loc=hop-dong' },
    { n: alerts.length - over, text: `hợp đồng hết hạn trong ${SOON_DAYS} ngày tới`, to: 'du-an?loc=hop-dong' },
    { n: loan, text: 'máy trưng bày, test chưa thu về', to: 'trung-bay-test' },
  ].filter((i) => i.n > 0);
  if (!items.length) return null;
  return (
    <ul className="attention" aria-label="Việc cần để ý">
      {items.map((i) => (
        <li key={i.text}>
          <Link to={`/${dept}/${i.to}`}>
            <b>{i.n}</b> {i.text}
          </Link>
        </li>
      ))}
    </ul>
  );
}
