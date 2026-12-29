import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Project } from '../../shared/types.ts';
import { JournalTable } from '../components/JournalTable.tsx';
import { MonthPicker } from '../components/MonthPicker.tsx';
import { Segments } from '../components/Segments.tsx';
import { matches, thisMonth, viMonth, waitingSlips } from '../format.ts';
import { placeName, useWorkbook } from '../store.tsx';

const KINDS = ['Tất cả', 'Lắp', 'Thu', 'Đổi'] as const;

export function NhatKy({ project }: { project?: Project }) {
  const { data, projects, types } = useWorkbook();
  const [kind, setKind] = useState<(typeof KINDS)[number]>('Tất cả');
  const [query, setQuery] = useState('');
  const [byMonth, setByMonth] = useState(false);
  const [month, setMonth] = useState(thisMonth());
  const [params] = useSearchParams();
  const [onlyWaiting, setOnlyWaiting] = useState(params.get('loc') === 'phieu');

  const all = project ? data.journal.filter((e) => e.project_id === project.id) : data.journal;
  const waiting = waitingSlips(all);
  const entries = all.filter(
    (e) =>
      (!onlyWaiting || e.slip === 'Chưa có phiếu') &&
      (!byMonth || e.date.startsWith(month)) &&
      (kind === 'Tất cả' || e.action.startsWith(kind)) &&
      (!query ||
        matches(`${projects.get(e.project_id ?? 0)?.code ?? ''} ${placeName(e, projects)} ${types.get(e.type_id)?.code} ${e.serial} ${e.person} ${e.ref} ${e.slip} ${e.slip_note} ${e.note}`, query)),
  );

  return (
    <>
      <div className="sheet-head">
        <div className="titles">
          <h1>{project ? 'Mọi thay đổi máy' : 'Nhật ký lắp, thu, đổi máy'}</h1>
          <p className="muted">{all.length ? `${entries.length === all.length ? '' : `${entries.length} trong `}${all.length} dòng, mới nhất ở trên.` : 'Chưa có dòng nào.'}</p>
        </div>
      </div>
      {all.length > 0 && (
        <div className="tools">
          <input className="search" type="search" aria-label="Lọc nhật ký" placeholder="Lọc theo dự án, máy, người" value={query} onChange={(e) => setQuery(e.target.value)} />
          <Segments label="Loại phát sinh" options={KINDS} value={kind} onChange={setKind} />
          {(waiting > 0 || onlyWaiting) && (
            <label className="check">
              <input type="checkbox" checked={onlyWaiting} onChange={(e) => setOnlyWaiting(e.target.checked)} />
              Chưa có phiếu ({waiting})
            </label>
          )}
          <label className="check">
            <input type="checkbox" checked={byMonth} onChange={(e) => setByMonth(e.target.checked)} />
            Chỉ xem một tháng
          </label>
          {byMonth && <MonthPicker value={month} onChange={setMonth} />}
        </div>
      )}
      <JournalTable
        entries={entries}
        history={project && all}
        empty={
          !all.length
            ? 'Mỗi lần lắp, thu hồi hay đổi máy sẽ hiện ở đây. Bấm “Ghi phát sinh” ở góc trên để thêm dòng đầu tiên.'
            : byMonth
              ? `Không có dòng nào khớp trong ${viMonth(month)}.`
              : 'Không có dòng nào khớp bộ lọc.'
        }
      />
    </>
  );
}
