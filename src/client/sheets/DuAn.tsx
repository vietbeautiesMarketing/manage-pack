import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { balances, sum } from '../../shared/calc.ts';
import type { Project } from '../../shared/types.ts';
import { Icon } from '../components/Icon.tsx';
import { ProjectCell } from '../components/Name.tsx';
import { Segments } from '../components/Segments.tsx';
import { SortTh, useSort } from '../components/Sort.tsx';
import { contractAlert, endIso, matches, splitName, viDate } from '../format.ts';
import { useOpenPanel } from '../panels.tsx';
import { useUi, useWorkbook } from '../store.tsx';
import { Status } from './TongHop.tsx';

const ALL = 'Tất cả';
const DUE = 'Cần xem hợp đồng';
const UNSET = 'Chưa ghi tình trạng';

export function DuAn() {
  const { data, dept, save } = useWorkbook();
  const openPanel = useOpenPanel();
  const ui = useUi();
  const [params] = useSearchParams();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(params.get('loc') === 'hop-dong' ? DUE : ALL);
  const [showDeleted, setShowDeleted] = useState(false);
  const at = useMemo(() => balances(data.journal), [data.journal]);
  const statuses = [...new Set(data.projects.map((p) => p.status).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
  const due = data.projects.filter(contractAlert).length;
  // Đang ghi dở thì có nút lọc những dự án còn trống để ghi cho hết.
  const unset = statuses.length > 0 && data.projects.some((p) => !p.status);
  const filters = [ALL, ...statuses, ...(unset ? [UNSET] : []), ...(due ? [DUE] : [])];

  const by = useSort<Project>(
    { code: (p) => p.code, name: (p) => splitName(p.name)[1], machines: (p) => sum(at.get(`p:${p.id}`)), end: endIso },
    { machines: -1 },
  );
  const rows = by.apply(
    data.projects.filter(
      (p) =>
        (filter === ALL || (filter === DUE ? !!contractAlert(p) : p.status === (filter === UNSET ? '' : filter))) &&
        (!query || matches(`${p.code} ${p.name} ${p.address} ${p.contract_no} ${p.manager} ${p.status} ${p.note}`, query)),
    ),
  );
  // Cột nào cả phòng chưa ghi gì thì không chiếm chỗ.
  const has = (key: keyof Project) => data.projects.some((p) => p[key]);
  const show = { machines: data.journal.length > 0, end: has('end_date'), manager: has('manager'), note: has('note') };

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
        <div className="titles">
          <h1>Dự án</h1>
          <p className="muted">
            {rows.length === data.projects.length ? '' : `${rows.length} trong `}
            {data.projects.length} dự án của {dept.toUpperCase()}.
          </p>
        </div>
        <div className="head-actions">
          {data.deletedProjects.length > 0 && (
            <button type="button" className="btn" aria-expanded={showDeleted} onClick={() => setShowDeleted(!showDeleted)}>
              Dự án đã xóa ({data.deletedProjects.length})
            </button>
          )}
          <button type="button" className="btn" onClick={() => openPanel({ kind: 'project' })}>
            <Icon name="plus" size={18} /> Thêm dự án
          </button>
        </div>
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
      <div className="tools">
        <input className="search" type="search" aria-label="Tìm dự án" placeholder="Tìm mã, tên, địa chỉ, hợp đồng" value={query} onChange={(e) => setQuery(e.target.value)} />
        {filters.length > 1 && <Segments label="Tình trạng" options={filters} value={filter} onChange={setFilter} />}
      </div>
      {rows.length ? (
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
              {show.machines && (
                <SortTh id="machines" by={by} className="num">
                  Số máy
                </SortTh>
              )}
              {show.end ? (
                <SortTh id="end" by={by}>
                  Hợp đồng, hạn
                </SortTh>
              ) : (
                <th>Hợp đồng</th>
              )}
              <th>{show.manager ? 'Tình trạng, phụ trách' : 'Tình trạng'}</th>
              {show.note && <th className="note">Ghi chú</th>}
              <th>
                <span className="sr-only">Sửa, xóa</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const n = sum(at.get(`p:${p.id}`));
              return (
                <tr key={p.id}>
                  <td className="stt">{p.stt}</td>
                  <td className="nowrap">
                    <Link className="code" to={`/${dept}/tong-hop?da=${p.id}`}>
                      {p.code}
                    </Link>
                  </td>
                  <td>
                    <ProjectCell project={p} />
                  </td>
                  {show.machines && (
                    <td className={`num strong ${n ? '' : 'zero'}`} data-label="Số máy">
                      {n || '·'}
                    </td>
                  )}
                  <td className="contract" data-label="Hợp đồng">
                    {p.contract_no}
                    {p.contract_date && <span className="sub pre">ký {p.contract_date}</span>}
                    {p.end_date && <span className="sub pre">kết thúc {p.end_date}</span>}
                  </td>
                  <td className="stack">
                    <Status project={p} />
                    {p.manager && <span className="sub">{p.manager}</span>}
                  </td>
                  {show.note && <td className="pre">{p.note && <Clamp text={p.note} />}</td>}
                  <td className="row-actions">
                    <button type="button" onClick={() => openPanel({ kind: 'project', project: p })}>
                      Sửa
                    </button>
                    <button type="button" className="del" onClick={() => void remove(p)}>
                      Xóa
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="empty">{data.projects.length ? 'Không có dự án nào khớp bộ lọc.' : 'Chưa có dự án nào. Bấm “Thêm dự án” để bắt đầu.'}</p>
      )}
    </>
  );
}

/** Ghi chú dài chỉ hiện 3 dòng, bấm để xem hết. */
function Clamp({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  if (text.length < 110 && text.split('\n').length < 4) return <>{text}</>;
  return (
    <button type="button" className={`clamp ${open ? 'open' : ''}`} aria-expanded={open} title={open ? 'Thu gọn' : 'Xem hết'} onClick={() => setOpen(!open)}>
      {text}
    </button>
  );
}
