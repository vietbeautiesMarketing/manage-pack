import { useMemo, useRef, useState } from 'react';
import { balances, locKey } from '../../shared/calc.ts';
import type { Action, Purpose } from '../../shared/types.ts';
import { today } from '../format.ts';
import { useWorkbook } from '../store.tsx';
import { ProjectPicker, TypePicker } from './Picker.tsx';
import { Segments } from './Segments.tsx';

const KINDS = ['Lắp máy', 'Thu hồi', 'Đổi máy'] as const;
export type Kind = (typeof KINDS)[number];
const PURPOSES = ['Hợp đồng', 'Trưng bày', 'Test'] as const;

interface Line {
  key: number;
  side: 'one' | 'old' | 'new';
  type_id: number | null;
  qty: string;
  serial: string;
}

let nextKey = 1;
const blank = (side: Line['side'], type_id: number | null = null, qty = '1'): Line => ({
  key: nextKey++, side, type_id, qty, serial: '',
});
const startLines = (kind: Kind, type?: number, qty?: number) =>
  kind === 'Đổi máy' ? [blank('old'), blank('new')] : [blank('one', type ?? null, String(qty ?? 1))];

function actionFor(kind: Kind, purpose: Purpose, side: Line['side']): Action {
  if (kind === 'Đổi máy') return side === 'old' ? 'Đổi đi hợp đồng' : 'Đổi về hợp đồng';
  const verb = kind === 'Lắp máy' ? 'Lắp' : 'Thu';
  return `${verb} ${purpose.toLowerCase()}` as Action;
}

export interface EntryStart {
  kind?: Kind;
  purpose?: Purpose;
  project_id?: number | null;
  place?: string;
  type_id?: number;
  qty?: number;
}

/** Ghi một lần phát sinh, có thể gồm nhiều loại máy. Lưu xong giữ ngày và người làm để nhập dự án kế tiếp. */
export function EntryForm({ start = {}, lockPurpose, onClose }: { start?: EntryStart; lockPurpose?: boolean; onClose: () => void }) {
  const { data, save } = useWorkbook();
  const [kind, setKind] = useState<Kind>(start.kind ?? 'Lắp máy');
  const [purpose, setPurpose] = useState<Purpose>(start.purpose ?? 'Hợp đồng');
  const [outside, setOutside] = useState(!!start.place);
  const [projectId, setProjectId] = useState<number | null>(start.project_id ?? null);
  const [place, setPlace] = useState(start.place ?? '');
  const [date, setDate] = useState(today());
  const [person, setPerson] = useState('');
  const [ref, setRef] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<Line[]>(() => startLines(kind, start.type_id, start.qty));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const isOutside = outside && purpose !== 'Hợp đồng';
  const loc = isOutside ? { project_id: null, place: place.trim() } : { project_id: projectId, place: '' };
  const onHand = useMemo(
    () => balances(data.journal, purpose).get(locKey(loc)) ?? new Map<number, number>(),
    [data.journal, purpose, loc.project_id, loc.place],
  );
  const places = useMemo(() => [...new Set(data.journal.filter((e) => e.place).map((e) => e.place))].sort(), [data.journal]);
  const people = useMemo(() => [...new Set(data.journal.map((e) => e.person).filter(Boolean))].sort(), [data.journal]);

  const changeKind = (k: Kind) => {
    setKind(k);
    if (k === 'Đổi máy') setPurpose('Hợp đồng');
    if ((k === 'Đổi máy') !== (kind === 'Đổi máy')) setLines(startLines(k));
  };
  const patch = (key: number, change: Partial<Line>) =>
    setLines((all) => all.map((l) => (l.key === key ? { ...l, ...change } : l)));

  async function submit() {
    if (isOutside ? !loc.place : !loc.project_id) {
      return setError(isOutside ? 'Nhập nơi đặt máy.' : 'Chọn mã dự án.');
    }
    if (lines.some((l) => !l.type_id)) return setError('Chọn loại máy cho mọi dòng, hoặc bỏ dòng trống.');
    if (lines.some((l) => !/^[1-9]\d*$/.test(l.qty))) return setError('Số lượng phải là số nguyên lớn hơn 0.');
    setError('');
    setBusy(true);
    const ok = await save(
      '/journal',
      'POST',
      {
        ...loc, date, person, ref, note,
        lines: lines.map((l) => ({
          type_id: l.type_id, action: actionFor(kind, purpose, l.side), qty: Number(l.qty), serial: l.serial,
        })),
      },
      'Đã ghi vào nhật ký.',
    );
    setBusy(false);
    if (!ok) return;
    if (start.type_id) return onClose();
    setLines(startLines(kind));
    setRef('');
    setNote('');
    form.current?.querySelector<HTMLInputElement>('.lines input')?.focus();
  }

  const lineRows = (side: Line['side'], heading: string) => (
    <fieldset className="lines">
      <legend>{heading}</legend>
      {lines
        .filter((l) => l.side === side)
        .map((l) => (
          <div className="line" key={l.key}>
            <TypePicker
              label="Loại máy"
              hideLabel
              types={data.types}
              onHand={kind !== 'Lắp máy' && side !== 'new' ? onHand : undefined}
              value={l.type_id}
              onChange={(type_id) => patch(l.key, { type_id })}
            />
            <input
              className="qty"
              inputMode="numeric"
              aria-label="Số lượng"
              value={l.qty}
              onFocus={(e) => e.target.select()}
              onChange={(e) => patch(l.key, { qty: e.target.value })}
            />
            <input
              className="serial"
              aria-label="Serial"
              placeholder="Serial (nếu có)"
              value={l.serial}
              onChange={(e) => patch(l.key, { serial: e.target.value })}
            />
            <button
              type="button"
              className="btn-text"
              disabled={lines.filter((x) => x.side === side).length === 1}
              onClick={() => setLines((all) => all.filter((x) => x.key !== l.key))}
            >
              Bỏ
            </button>
          </div>
        ))}
      <button type="button" className="btn-text" onClick={() => setLines((all) => [...all, blank(side)])}>
        Thêm loại máy
      </button>
    </fieldset>
  );

  return (
    <form
      ref={form}
      className="panel entry-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="row">
        <Segments label="Việc đã làm" options={KINDS.filter((k) => !lockPurpose || k !== 'Đổi máy')} value={kind} onChange={changeKind} />
        {kind !== 'Đổi máy' && !lockPurpose && (
          <Segments label="Mục đích" options={PURPOSES} value={purpose} onChange={setPurpose} />
        )}
      </div>
      <div className="row">
        <label className="field">
          <span>Ngày</span>
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {isOutside ? (
          <label className="field grow">
            <span>Nơi đặt máy</span>
            <input
              list="places"
              maxLength={200}
              placeholder="Showroom, tên khách đang test…"
              value={place}
              onChange={(e) => setPlace(e.target.value)}
            />
            <datalist id="places">
              {places.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </label>
        ) : (
          <ProjectPicker label="Mã dự án" className="grow" projects={data.projects} value={projectId} onChange={setProjectId} />
        )}
        {purpose !== 'Hợp đồng' && (
          <label className="check">
            <input type="checkbox" checked={outside} onChange={(e) => setOutside(e.target.checked)} />
            Không thuộc dự án nào
          </label>
        )}
      </div>
      {!isOutside && projectId && (
        <p className="hint">{data.projects.find((p) => p.id === projectId)?.name}</p>
      )}
      {kind === 'Đổi máy' ? (
        <div className="swap">
          {lineRows('old', 'Đổi đi: máy cũ rời dự án')}
          {lineRows('new', 'Đổi về: máy mới giao cho dự án')}
        </div>
      ) : (
        lineRows('one', kind === 'Lắp máy' ? 'Máy lắp' : 'Máy thu hồi')
      )}
      <div className="row">
        <label className="field">
          <span>Người thực hiện</span>
          <input list="people" maxLength={200} value={person} onChange={(e) => setPerson(e.target.value)} />
          <datalist id="people">
            {people.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </label>
        <label className="field">
          <span>Biên bản / Tham chiếu</span>
          <input maxLength={200} value={ref} onChange={(e) => setRef(e.target.value)} />
        </label>
        <label className="field grow">
          <span>Ghi chú</span>
          <input maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button className="btn btn-main" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Ghi vào nhật ký'}
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Đóng
        </button>
      </div>
    </form>
  );
}
