import { PAPER_KINDS } from '../../shared/types.ts';
import type { Paper, PaperKind } from '../../shared/types.ts';
import { today } from '../format.ts';
import { Segments } from './Segments.tsx';

const NONE = 'Không ghi';
const OPTIONS = [NONE, 'Chưa có', 'Đã nhận'] as const;

/** Bốn loại giấy tờ, mỗi loại một dòng. Đổi máy dùng hai khối này: máy đổi đi và máy đổi về. */
export function PaperFields({ title, value, onChange }: { title: string; value: Paper[]; onChange: (papers: Paper[]) => void }) {
  const patch = (kind: PaperKind, change: Partial<Paper>) => {
    const old = value.find((p) => p.kind === kind) ?? { kind, state: '', date: '', note: '' };
    onChange([...value.filter((p) => p.kind !== kind), { ...old, ...change }]);
  };
  return (
    <fieldset className="papers">
      <legend>{title}</legend>
      {PAPER_KINDS.map((kind) => {
        const p = value.find((x) => x.kind === kind);
        const got = p?.state === 'Đã nhận';
        return (
          <div className="paper-row" key={kind}>
            <b>{kind}</b>
            <Segments
              label={kind}
              options={OPTIONS}
              value={p?.state || NONE}
              onChange={(o) => patch(kind, { state: o === NONE ? '' : o, date: o === 'Đã nhận' ? p?.date || today() : '' })}
            />
            {(p?.state || p?.note) && (
              <div className="paper-more">
                {got && (
                  <input type="date" required aria-label={`Ngày nhận ${kind.toLowerCase()}`} title="Ngày nhận" value={p.date} onChange={(e) => patch(kind, { date: e.target.value })} />
                )}
                <input
                  maxLength={2000}
                  aria-label={`Số hoặc ghi chú ${kind.toLowerCase()}`}
                  placeholder={got ? 'Số, ghi chú' : 'Ghi chú: khách đang giữ, chờ ký…'}
                  value={p.note}
                  onChange={(e) => patch(kind, { note: e.target.value })}
                />
              </div>
            )}
          </div>
        );
      })}
    </fieldset>
  );
}
