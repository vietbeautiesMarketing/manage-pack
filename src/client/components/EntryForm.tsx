import { useMemo, useRef, useState } from 'react';
import { balances, locKey, signed } from '../../shared/calc.ts';
import { ACTION_NAMES, ACTIONS } from '../../shared/types.ts';
import type { Action, Paper, Purpose } from '../../shared/types.ts';
import { today } from '../format.ts';
import { useWorkbook } from '../store.tsx';
import { Drawer } from './Drawer.tsx';
import { ProjectName } from './Name.tsx';
import { PaperFields } from './PaperFields.tsx';
import { PersonField } from './PersonField.tsx';
import { ProjectPicker, TypePicker } from './Picker.tsx';
import { Icon } from './Icon.tsx';
import { Segments } from './Segments.tsx';

const KINDS = ['Lắp máy', 'Thu hồi', 'Đổi máy'] as const;
export type Kind = (typeof KINDS)[number];
const KIND_HINTS: Record<Kind, string> = { 'Lắp máy': 'Giao máy cho khách', 'Thu hồi': 'Lấy máy về', 'Đổi máy': 'Giao máy mới, lấy máy cũ' };
const PURPOSES = ['Đang lắp', 'Trưng bày', 'Test'] as const;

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
  kind === 'Đổi máy' ? [blank('new'), blank('old')] : [blank('one', type ?? null, String(qty ?? 1))];

function actionFor(kind: Kind, purpose: Purpose, side: Line['side']): Action {
  if (kind === 'Đổi máy') return side === 'new' ? 'Đổi đi hợp đồng' : 'Đổi về hợp đồng';
  const verb = kind === 'Lắp máy' ? 'Lắp' : 'Thu';
  return ACTION_NAMES.find((a) => ACTIONS[a].purpose === purpose && a.startsWith(verb))!;
}

export interface EntryStart {
  /** Mở từ sheet Trưng bày & Test: mục đích đã rõ, không cho đổi. */
  lockPurpose?: boolean;
  kind?: Kind;
  purpose?: Purpose;
  project_id?: number | null;
  place?: string;
  type_id?: number;
  qty?: number;
}

/** Ghi một lần phát sinh, có thể gồm nhiều loại máy. Lưu xong giữ ngày và người làm để nhập dự án kế tiếp. */
export function EntryForm({ start, onClose }: { start: EntryStart; onClose: () => void }) {
  const { data, types, save } = useWorkbook();
  const lockPurpose = start.lockPurpose;
  const [kind, setKind] = useState<Kind>(start.kind ?? 'Lắp máy');
  const [purpose, setPurpose] = useState<Purpose>(start.purpose ?? 'Đang lắp');
  const [outside, setOutside] = useState(!!start.place);
  const [projectId, setProjectId] = useState<number | null>(start.project_id ?? null);
  const [place, setPlace] = useState(start.place ?? '');
  const [date, setDate] = useState(today());
  const [person, setPerson] = useState('');
  // Đổi máy có hai bộ giấy tờ: của máy đổi đi và của máy đổi về.
  const [papers, setPapers] = useState<Record<Line['side'], Paper[]>>({ one: [], old: [], new: [] });
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<Line[]>(() => startLines(kind, start.type_id, start.qty));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState('');
  const form = useRef<HTMLFormElement>(null);

  const isOutside = outside && purpose !== 'Đang lắp';
  const loc = isOutside ? { project_id: null, place: place.trim() } : { project_id: projectId, place: '' };
  const onHand = useMemo(
    () => balances(data.journal, purpose).get(locKey(loc)) ?? new Map<number, number>(),
    [data.journal, purpose, loc.project_id, loc.place],
  );
  const places = useMemo(() => [...new Set(data.journal.filter((e) => e.place).map((e) => e.place))].sort(), [data.journal]);

  const changeKind = (k: Kind) => {
    setKind(k);
    if (k === 'Đổi máy') setPurpose('Đang lắp');
    if ((k === 'Đổi máy') !== (kind === 'Đổi máy')) setLines(startLines(k));
  };
  const patch = (key: number, change: Partial<Line>) =>
    setLines((all) => all.map((l) => (l.key === key ? { ...l, ...change } : l)));

  // Số máy trước và sau khi ghi, để người nhập tự thấy sai trước khi bấm lưu.
  const effect = useMemo(() => {
    const change = new Map<number, number>();
    for (const l of lines) {
      if (l.type_id && /^[1-9]\d*$/.test(l.qty)) {
        change.set(l.type_id, (change.get(l.type_id) ?? 0) + signed({ action: actionFor(kind, purpose, l.side), qty: Number(l.qty) }));
      }
    }
    return [...change].map(([id, n]) => ({ id, before: onHand.get(id) ?? 0, after: (onHand.get(id) ?? 0) + n }));
  }, [lines, kind, purpose, onHand]);
  const located = isOutside ? !!loc.place : !!loc.project_id;
  const held = [...onHand].filter(([, n]) => n);

  async function submit(again: boolean) {
    if (isOutside ? !loc.place : !loc.project_id) {
      return setError(isOutside ? 'Nhập nơi đặt máy.' : 'Chọn mã dự án.');
    }
    if (lines.some((l) => !l.type_id)) return setError('Chọn loại máy cho mọi dòng, hoặc bỏ dòng trống.');
    if (lines.some((l) => !/^[1-9]\d*$/.test(l.qty))) return setError('Số lượng phải là số nguyên lớn hơn 0.');
    setError('');
    setSaved('');
    setBusy(true);
    const ok = await save(
      '/journal',
      'POST',
      {
        ...loc, date, person, note, papers: papers.one,
        lines: lines.map((l) => ({
          type_id: l.type_id, action: actionFor(kind, purpose, l.side), qty: Number(l.qty), serial: l.serial,
          papers: l.side === 'one' ? undefined : papers[l.side],
        })),
      },
      'Đã ghi vào nhật ký.',
    );
    setBusy(false);
    if (!ok) return;
    if (!again) return onClose();
    setSaved(`Đã ghi cho ${isOutside ? loc.place : data.projects.find((p) => p.id === loc.project_id)?.code}. Nhập tiếp dòng khác, ngày và người thực hiện được giữ lại.`);
    setLines(startLines(kind));
    setPapers({ one: [], old: [], new: [] });
    setNote('');
    form.current?.querySelector<HTMLInputElement>('.lines input')?.focus();
  }

  const paperFields = (side: Line['side'], title: string) => (
    <PaperFields title={title} value={papers[side]} onChange={(p) => setPapers((all) => ({ ...all, [side]: p }))} />
  );
  // Máy trưng bày, máy test gọi đúng tên; "máy lắp" chỉ dùng cho nhóm đang lắp.
  const machineWord = purpose === 'Đang lắp' ? (kind === 'Lắp máy' ? 'Máy lắp' : 'Máy thu hồi') : `Máy ${purpose.toLowerCase()}${kind === 'Thu hồi' ? ' thu về' : ''}`;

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
              className="btn-icon"
              aria-label="Bỏ dòng này"
              disabled={lines.filter((x) => x.side === side).length === 1}
              onClick={() => setLines((all) => all.filter((x) => x.key !== l.key))}
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        ))}
      <button type="button" className="btn-text" onClick={() => setLines((all) => [...all, blank(side)])}>
        <Icon name="plus" size={16} /> Thêm loại máy
      </button>
    </fieldset>
  );

  return (
    <Drawer title={lockPurpose ? `Ghi máy ${purpose.toLowerCase()}` : 'Ghi phát sinh'} onClose={onClose}>
    <form
      ref={form}
      className="drawer-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit((e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'again');
      }}
    >
      <div className="drawer-body">
      <div className="choices" role="group" aria-label="Việc đã làm">
        {KINDS.filter((k) => !lockPurpose || k !== 'Đổi máy').map((k) => (
          <button key={k} type="button" aria-pressed={k === kind} onClick={() => changeKind(k)}>
            <b>{k}</b>
            <span>{KIND_HINTS[k]}</span>
          </button>
        ))}
      </div>
      {kind !== 'Đổi máy' && !lockPurpose && (
        <div className="field">
          <span>Nhóm máy</span>
          <Segments label="Nhóm máy" options={PURPOSES} value={purpose} onChange={setPurpose} />
        </div>
      )}
      <div className="where">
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
        {purpose !== 'Đang lắp' && (
          <label className="check">
            <input type="checkbox" checked={outside} onChange={(e) => setOutside(e.target.checked)} />
            Không thuộc dự án nào
          </label>
        )}
      </div>
      {located && (
        <div className="drawer-target">
          {!isOutside && <ProjectName name={data.projects.find((p) => p.id === projectId)?.name ?? ''} />}
          <span className="sub">
            {held.length
              ? `${purpose === 'Đang lắp' ? purpose : `Đang ${purpose.toLowerCase()}`}: ${held.map(([id, n]) => `${n} ${types.get(id)?.code}`).join(', ')}`
              : `Sổ chưa có máy ${purpose.toLowerCase()} nào ở đây.`}
          </span>
        </div>
      )}
      {kind === 'Đổi máy' ? (
        <div className="swap">
          <div className="swap-side">
            {lineRows('new', 'Đổi đi: máy mới giao cho khách')}
            {paperFields('new', 'Giấy tờ của máy đổi đi')}
          </div>
          <div className="swap-side">
            {lineRows('old', 'Đổi về: máy cũ thu về công ty')}
            {paperFields('old', 'Giấy tờ của máy đổi về')}
          </div>
        </div>
      ) : (
        lineRows('one', machineWord)
      )}
      {located && effect.length > 0 && (
        <p className="effect">
          Sau khi ghi:{' '}
          {effect.map((x) => (
            <span key={x.id} className={x.after < 0 ? 'bad' : ''}>
              {types.get(x.id)?.code} {x.before} → <b>{x.after}</b>
            </span>
          ))}
        </p>
      )}
      <div className="form-grid">
        <PersonField label="Người thực hiện" role="any" value={person} onChange={setPerson} />
        <label className="field">
          <span>Ghi chú</span>
          <input maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      {kind !== 'Đổi máy' && paperFields('one', 'Giấy tờ')}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {saved && <p className="form-ok">{saved}</p>}
      </div>
      <div className="drawer-foot">
        <button className="btn btn-main" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Ghi vào nhật ký'}
        </button>
        <button className="btn" value="again" disabled={busy}>
          Ghi rồi nhập tiếp
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Đóng
        </button>
      </div>
    </form>
    </Drawer>
  );
}
