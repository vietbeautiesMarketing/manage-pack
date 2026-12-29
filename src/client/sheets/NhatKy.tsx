import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PAPER_KINDS } from '../../shared/types.ts';
import type { PaperKind, Project } from '../../shared/types.ts';
import { JournalTable } from '../components/JournalTable.tsx';
import { MonthPicker } from '../components/MonthPicker.tsx';
import { Segments } from '../components/Segments.tsx';
import { matches, missingPapers, thisMonth, viMonth } from '../format.ts';
import { placeName, useWorkbook } from '../store.tsx';

const ANY = 'any';
const KINDS = ['Tất cả', 'Lắp', 'Thu', 'Đổi'] as const;

export function NhatKy({ project }: { project?: Project }) {
  const { data, projects, types } = useWorkbook();
  const [kind, setKind] = useState<(typeof KINDS)[number]>('Tất cả');
  const [query, setQuery] = useState('');
  const [byMonth, setByMonth] = useState(false);
  const [month, setMonth] = useState(thisMonth());
  const [params] = useSearchParams();
  const [missing, setMissing] = useState<'' | typeof ANY | PaperKind>(params.get('loc') === 'giay-to' ? ANY : '');

  const all = project ? data.journal.filter((e) => e.project_id === project.id) : data.journal;
  const waiting = missingPapers(all);
  const entries = all.filter(
    (e) =>
      (!missing || e.papers.some((p) => p.state === 'Chưa có' && (missing === ANY || p.kind === missing))) &&
      (!byMonth || e.date.startsWith(month)) &&
      (kind === 'Tất cả' || e.action.startsWith(kind)) &&
      (!query ||
        matches(`${projects.get(e.project_id ?? 0)?.code ?? ''} ${placeName(e, projects)} ${types.get(e.type_id)?.code} ${e.serial} ${e.person} ${e.papers.map((p) => `${p.state} ${p.kind} ${p.note}`).join(' ')} ${e.note}`, query)),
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
          {(waiting > 0 || missing) && (
            <select aria-label="Lọc theo giấy tờ" value={missing} onChange={(e) => setMissing(e.target.value as typeof missing)}>
              <option value="">Mọi giấy tờ</option>
              <option value={ANY}>Còn thiếu giấy tờ ({waiting})</option>
              {PAPER_KINDS.map((k) => (
                <option key={k} value={k}>
                  Chưa có {k.toLowerCase()} ({missingPapers(all, k)})
                </option>
              ))}
            </select>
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
