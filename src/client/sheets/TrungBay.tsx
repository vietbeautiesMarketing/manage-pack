import { useState } from 'react';
import { Link } from 'react-router-dom';
import { outstanding, purposeOf } from '../../shared/calc.ts';
import type { Project } from '../../shared/types.ts';
import { EntryForm } from '../components/EntryForm.tsx';
import type { EntryStart } from '../components/EntryForm.tsx';
import { JournalTable } from '../components/JournalTable.tsx';
import { Segments } from '../components/Segments.tsx';
import { ago, viDate } from '../format.ts';
import { placeName, useWorkbook } from '../store.tsx';

const TABS = ['Trưng bày', 'Test'] as const;

export function TrungBay({ project }: { project?: Project }) {
  const { data, dept, projects, types } = useWorkbook();
  const [purpose, setPurpose] = useState<(typeof TABS)[number]>('Trưng bày');
  const [form, setForm] = useState<(EntryStart & { key: string }) | null>(null);

  const entries = data.journal.filter((e) => purposeOf(e) === purpose && (!project || e.project_id === project.id));
  const rows = outstanding(entries, purpose);
  const total = rows.reduce((a, r) => a + r.qty, 0);
  const word = purpose.toLowerCase();

  return (
    <>
      <div className="sheet-head">
        <h1>Máy {word} đang ở ngoài</h1>
        <Segments
          label="Loại"
          options={TABS}
          value={purpose}
          onChange={(p) => {
            setPurpose(p);
            setForm(null);
          }}
        />
        {!form && (
          <button type="button" className="btn btn-main" onClick={() => setForm({ key: 'new', kind: 'Lắp máy', project_id: project?.id })}>
            Đưa máy đi {word}
          </button>
        )}
        {total > 0 && <p className="muted">{total} máy chưa thu về</p>}
      </div>
      {form && <EntryForm key={`${purpose}-${form.key}`} start={{ ...form, purpose }} lockPurpose onClose={() => setForm(null)} />}
      {rows.length ? (
        <table className="grid fit">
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
                      <Link to={`/${dept}/tong-hop?da=${r.project_id}`}>{projects.get(r.project_id)?.code}</Link> {placeName(r, projects)}
                    </>
                  ) : (
                    r.place
                  )}
                </td>
                <td className="nowrap" title={types.get(r.type_id)?.name}>
                  {types.get(r.type_id)?.code}
                </td>
                <td className="num strong">{r.qty}</td>
                <td className="nowrap">{viDate(r.since)}</td>
                <td className="nowrap">{ago(r.since)}</td>
                <td className="row-actions">
                  <button
                    type="button"
                    className="btn-text"
                    onClick={() => {
                      setForm({ key: r.key, kind: 'Thu hồi', project_id: r.project_id, place: r.place, type_id: r.type_id, qty: r.qty });
                      document.querySelector('.sheet')?.scrollTo({ top: 0 });
                    }}
                  >
                    Thu về
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="empty">Không có máy {word} nào đang ở ngoài.</p>
      )}
      <div className="sheet-head">
        <h2>Lịch sử {word}</h2>
      </div>
      <JournalTable entries={entries} empty={`Chưa ghi lần ${word} nào.`} />
    </>
  );
}
