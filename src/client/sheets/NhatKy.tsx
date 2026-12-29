import { useState } from 'react';
import type { Project } from '../../shared/types.ts';
import { EntryForm } from '../components/EntryForm.tsx';
import { JournalTable } from '../components/JournalTable.tsx';
import { MonthPicker } from '../components/MonthPicker.tsx';
import { thisMonth, viMonth } from '../format.ts';
import { useWorkbook } from '../store.tsx';

export function NhatKy({ project }: { project?: Project }) {
  const { data } = useWorkbook();
  const [adding, setAdding] = useState(false);
  const [byMonth, setByMonth] = useState(false);
  const [month, setMonth] = useState(thisMonth());

  const all = project ? data.journal.filter((e) => e.project_id === project.id) : data.journal;
  const entries = byMonth ? all.filter((e) => e.date.startsWith(month)) : all;

  return (
    <>
      <div className="sheet-head">
        <h1>{project ? `Mọi thay đổi máy của ${project.code}` : 'Nhật ký lắp, thu, đổi máy'}</h1>
        {!adding && (
          <button type="button" className="btn btn-main" onClick={() => setAdding(true)}>
            Ghi phát sinh
          </button>
        )}
        <label className="check">
          <input type="checkbox" checked={byMonth} onChange={(e) => setByMonth(e.target.checked)} />
          Chỉ xem một tháng
        </label>
        {byMonth && <MonthPicker value={month} onChange={setMonth} />}
      </div>
      {adding && <EntryForm start={{ project_id: project?.id }} onClose={() => setAdding(false)} />}
      <JournalTable
        entries={entries}
        history={project && all}
        empty={byMonth ? `Không có phát sinh nào trong ${viMonth(month)}.` : 'Chưa có phát sinh nào. Bấm “Ghi phát sinh” để thêm dòng đầu tiên.'}
      />
    </>
  );
}
