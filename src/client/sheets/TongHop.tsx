import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { balances, sum } from '../../shared/calc.ts';
import type { Project, Purpose } from '../../shared/types.ts';
import { JournalTable } from '../components/JournalTable.tsx';
import { Segments } from '../components/Segments.tsx';
import { ago, matches, viDate } from '../format.ts';
import { useWorkbook } from '../store.tsx';

export function TongHop({ project }: { project?: Project }) {
  return project ? <OneProject project={project} /> : <Matrix />;
}

function OneProject({ project: p }: { project: Project }) {
  const { data, dept } = useWorkbook();
  const entries = data.journal.filter((e) => e.project_id === p.id);
  const visits = data.visits.filter((v) => v.project_id === p.id);
  const key = `p:${p.id}`;
  const all = balances(entries).get(key) ?? new Map<number, number>();
  const by = (purpose: Purpose) => balances(entries, purpose).get(key) ?? new Map<number, number>();
  const cols = { hd: by('Hợp đồng'), tb: by('Trưng bày'), test: by('Test') };
  const rows = data.types.filter((t) => [all, cols.hd, cols.tb, cols.test].some((m) => m.get(t.id)));

  const facts: [string, string][] = [
    ['Địa chỉ', p.address],
    ['Số hợp đồng', p.contract_no],
    ['Ngày hợp đồng', p.contract_date],
    ['Ngày kết thúc', p.end_date],
    ['Người phụ trách', p.manager],
    ['Tình trạng', p.status],
    ['Máy lắp theo hợp đồng', p.contract_machines],
    ['Phiếu bảo hành, phụ lục', p.doc_note],
    ['Ghi chú', p.note],
    ['Ghi chú kế toán', p.acct_note],
  ];

  return (
    <>
      <div className="sheet-head">
        <h1>{p.name}</h1>
      </div>
      <div className="project">
        <section aria-label="Số máy hiện tại">
          <p className="count">
            <b>{sum(all)}</b> máy đang ở dự án
          </p>
          {rows.length ? (
            <table className="grid fit">
              <thead>
                <tr>
                  <th>Loại máy</th>
                  <th className="num">Tổng</th>
                  <th className="num">Hợp đồng</th>
                  <th className="num">Trưng bày</th>
                  <th className="num">Test</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id}>
                    <td className="nowrap" title={t.name}>{t.code}</td>
                    <Num n={all.get(t.id) ?? 0} strong />
                    {[cols.hd, cols.tb, cols.test].map((m, i) => (
                      <Num key={i} n={m.get(t.id) ?? 0} />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="empty">Dự án này hiện không giữ máy nào.</p>
          )}
          <p className="last-visit">
            {visits[0]
              ? `Bảo trì gần nhất: ${viDate(visits[0].date)}, ${ago(visits[0].date)}. `
              : 'Chưa ghi lần bảo trì nào. '}
            <Link to={`/${dept}/bao-tri?da=${p.id}`}>Mở sheet Bảo trì</Link>
          </p>
        </section>
        <dl className="facts">
          <div>
            <dt>Mã dự án</dt>
            <dd>{p.code}</dd>
          </div>
          {facts
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd className="pre">{v}</dd>
              </div>
            ))}
        </dl>
      </div>
      <div className="sheet-head">
        <h2>Thay đổi gần đây</h2>
        <Link to={`/${dept}/nhat-ky?da=${p.id}`}>Xem tất cả {entries.length} dòng</Link>
      </div>
      <JournalTable entries={entries.slice(0, 5)} history={entries} empty="Chưa có lần lắp, thu hồi hay đổi máy nào." />
    </>
  );
}

function Num({ n, strong }: { n: number; strong?: boolean }) {
  return <td className={`num ${n < 0 ? 'bad' : ''} ${n === 0 ? 'zero' : ''} ${strong ? 'strong' : ''}`}>{n || '·'}</td>;
}

const VIEWS = ['Tất cả', 'Hợp đồng', 'Trưng bày', 'Test'] as const;

function Matrix() {
  const { data, dept } = useWorkbook();
  const [view, setView] = useState<(typeof VIEWS)[number]>('Tất cả');
  const [query, setQuery] = useState('');
  // Chưa nhập số máy nào thì hiện sẵn mọi dự án, không để bảng trống.
  const [showEmpty, setShowEmpty] = useState(data.journal.length === 0);

  const at = useMemo(() => balances(data.journal, view === 'Tất cả' ? undefined : view), [data.journal, view]);

  const rows = useMemo(() => {
    const inProjects = data.projects.map((p) => ({ key: `p:${p.id}`, id: p.id as number | null, code: p.code, name: p.name, address: p.address }));
    const outside = [...at.keys()]
      .filter((k) => k.startsWith('x:'))
      .map((k) => ({ key: k, id: null as number | null, code: 'Ngoài dự án', name: k.slice(2), address: '' }));
    return [...inProjects, ...outside]
      .map((r) => ({ ...r, at: at.get(r.key), total: sum(at.get(r.key)) }))
      .filter((r) => showEmpty || [...(r.at?.values() ?? [])].some(Boolean))
      .filter((r) => !query || matches(`${r.code} ${r.name} ${r.address}`, query));
  }, [data.projects, at, query, showEmpty]);

  const totals = new Map(data.types.map((t) => [t.id, rows.reduce((a, r) => a + (r.at?.get(t.id) ?? 0), 0)]));
  const types = data.types.filter((t) => rows.some((r) => r.at?.get(t.id)));

  return (
    <>
      <div className="sheet-head">
        <h1>Máy đang ở khách hàng</h1>
        <Segments label="Xem theo" options={VIEWS} value={view} onChange={setView} />
        <input className="search" type="search" aria-label="Lọc danh sách" placeholder="Lọc theo mã, tên, địa chỉ" value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className="check">
          <input type="checkbox" checked={showEmpty} onChange={(e) => setShowEmpty(e.target.checked)} />
          Hiện cả dự án không có máy
        </label>
      </div>
      {rows.length ? (
        <table className="grid matrix">
          <thead>
            <tr>
              <th className="pin1">Mã dự án</th>
              <th className="pin2">Tên dự án</th>
              <th className="num">Tổng</th>
              {types.map((t) => (
                <th key={t.id} className="num" title={t.name}>
                  {t.code}
                </th>
              ))}
            </tr>
            <tr className="totals">
              <th className="pin1">{rows.length} dòng</th>
              <th className="pin2">Tổng số máy</th>
              <th className="num">{rows.reduce((a, r) => a + r.total, 0)}</th>
              {types.map((t) => (
                <th key={t.id} className="num">
                  {totals.get(t.id)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td className="pin1 nowrap">{r.id ? <Link to={`/${dept}/tong-hop?da=${r.id}`}>{r.code}</Link> : <span className="muted">{r.code}</span>}</td>
                <td className="pin2" title={r.address}>
                  {r.name}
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
        <p className="empty">{query ? `Không có dự án nào khớp “${query}”.` : `Không có máy ${view === 'Tất cả' ? '' : `${view.toLowerCase()} `}nào đang ở ngoài.`}</p>
      )}
    </>
  );
}
