import { useState } from 'react';
import { Link } from 'react-router-dom';
import { outstanding, purposeOf } from '../../shared/calc.ts';
import type { Project } from '../../shared/types.ts';
import { Icon } from '../components/Icon.tsx';
import { JournalTable } from '../components/JournalTable.tsx';
import { ProjectName } from '../components/Name.tsx';
import { Segments } from '../components/Segments.tsx';
import { ago, viDate } from '../format.ts';
import { useOpenPanel } from '../panels.tsx';
import { placeName, useWorkbook } from '../store.tsx';

const TABS = ['Trưng bày', 'Test'] as const;

export function TrungBay({ project }: { project?: Project }) {
  const { data, dept, projects, types } = useWorkbook();
  const [purpose, setPurpose] = useState<(typeof TABS)[number]>('Trưng bày');
  const openPanel = useOpenPanel();

  const entries = data.journal.filter((e) => purposeOf(e) === purpose && (!project || e.project_id === project.id));
  const rows = outstanding(entries, purpose);
  const total = rows.reduce((a, r) => a + r.qty, 0);
  const word = purpose.toLowerCase();

  return (
    <>
      <div className="sheet-head">
        <div className="titles">
          <h1>Máy {word} đang ở ngoài</h1>
          <p className="muted">{total > 0 ? `${total} máy chưa thu về, để lâu nhất ở trên.` : `Không có máy ${word} nào đang ở ngoài.`}</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn" onClick={() => openPanel({ kind: 'entry', start: { lockPurpose: true, purpose, kind: 'Lắp máy', project_id: project?.id } })}>
            <Icon name="plus" size={18} /> Đưa máy đi {word}
          </button>
        </div>
      </div>
      <div className="tools">
        <Segments label="Loại" options={TABS} value={purpose} onChange={setPurpose} />
      </div>
      {rows.length > 0 && (
        <table className="grid cards">
          <thead>
            <tr>
              <th className="wide">Nơi đặt máy</th>
              <th>Loại máy</th>
              <th className="num">Số lượng</th>
              <th>Từ ngày</th>
              <th>Đã để</th>
              <th>
                <span className="sr-only">Thu về</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>
                  {r.project_id !== null ? (
                    <>
                      <Link className="code" to={`/${dept}/tong-hop?da=${r.project_id}`}>
                        {projects.get(r.project_id)?.code}
                      </Link>{' '}
                      <ProjectName name={placeName(r, projects)} />
                    </>
                  ) : (
                    r.place
                  )}
                </td>
                <td className="nowrap strong" title={types.get(r.type_id)?.name} data-label="Loại máy">
                  {types.get(r.type_id)?.code}
                </td>
                <td className="num strong big" data-label="Số lượng">{r.qty}</td>
                <td className="nowrap" data-label="Từ ngày">{viDate(r.since)}</td>
                <td className="nowrap" data-label="Đã để">{ago(r.since).replace(' trước', '')}</td>
                <td className="row-actions">
                  <button
                    type="button"
                    onClick={() =>
                      openPanel({
                        kind: 'entry',
                        start: { lockPurpose: true, purpose, kind: 'Thu hồi', project_id: r.project_id, place: r.place, type_id: r.type_id, qty: r.qty },
                      })
                    }
                  >
                    Thu về
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <h2 className="section-title">Lịch sử {word}</h2>
      <JournalTable entries={entries} empty={`Chưa ghi lần ${word} nào.`} />
    </>
  );
}
