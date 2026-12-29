import type { Paper, Slip } from '../../shared/types.ts';
import { today } from '../format.ts';
import { Segments } from './Segments.tsx';

export const NO_PAPER: Paper = { ref: '', slip: '', slip_note: '', slip_date: '' };
const NONE = 'Không ghi';
const OPTIONS = [NONE, 'Chưa có phiếu', 'Đã nhận phiếu'] as const;

/** Biên bản và phiếu. Đổi máy dùng hai khối này, một cho máy đổi đi, một cho máy đổi về. */
export function PaperFields({ title, value, onChange }: { title: string; value: Paper; onChange: (p: Paper) => void }) {
  const set = (change: Partial<Paper>) => onChange({ ...value, ...change });
  return (
    <fieldset className="paper">
      <legend>{title}</legend>
      <div className="paper-state">
        <Segments
          label="Tình trạng phiếu"
          options={OPTIONS}
          value={value.slip || NONE}
          onChange={(o) => set({ slip: o === NONE ? '' : (o as Slip), slip_date: o === 'Đã nhận phiếu' ? value.slip_date || today() : '' })}
        />
        {value.slip === 'Đã nhận phiếu' && (
          <label className="field">
            <span>Ngày nhận phiếu</span>
            <input type="date" required value={value.slip_date} onChange={(e) => set({ slip_date: e.target.value })} />
          </label>
        )}
      </div>
      <div className="form-grid">
        <label className="field">
          <span>Biên bản / Tham chiếu</span>
          <input maxLength={200} value={value.ref} onChange={(e) => set({ ref: e.target.value })} />
        </label>
        <label className="field">
          <span>Ghi chú phiếu</span>
          <input maxLength={2000} placeholder="Thiếu chữ ký, khách đang giữ…" value={value.slip_note} onChange={(e) => set({ slip_note: e.target.value })} />
        </label>
      </div>
    </fieldset>
  );
}
