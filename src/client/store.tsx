import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { monthStatus } from '../shared/calc.ts';
import type { MonthStatus } from '../shared/calc.ts';
import type { Dept, DeptData, Entry, MachineType, Project, Visit } from '../shared/types.ts';
import { api, ApiError, messageOf } from './api.ts';
import { thisMonth } from './format.ts';

/* Thông báo và hộp xác nhận */

interface ConfirmOptions {
  title: string;
  message: string;
  action: string;
  danger?: boolean;
}
interface Ui {
  toast: (message: string, kind?: 'ok' | 'error') => void;
  confirm: (o: ConfirmOptions) => Promise<boolean>;
}
const UiContext = createContext<Ui>(null!);
export const useUi = () => useContext(UiContext);

export function UiProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<{ text: string; kind: 'ok' | 'error'; key: number } | null>(null);
  const [ask, setAsk] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const toasts = useRef<HTMLDivElement>(null);

  const ui = useMemo<Ui>(
    () => ({
      toast: (text, kind = 'ok') => setMessage({ text, kind, key: Date.now() }),
      confirm: (o) => new Promise((resolve) => setAsk({ ...o, resolve })),
    }),
    [],
  );

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), message.kind === 'error' ? 8000 : 3500);
    return () => clearTimeout(t);
  }, [message]);

  // popover: thông báo phải nổi trên cả ngăn nhập liệu đang mở, nếu không báo lỗi sẽ bị che.
  useEffect(() => {
    const el = toasts.current;
    if (!el?.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (message) el.showPopover();
  }, [message]);

  useEffect(() => {
    if (ask) dialog.current?.showModal();
  }, [ask]);

  const answer = (ok: boolean) => {
    dialog.current?.close();
    ask?.resolve(ok);
    setAsk(null);
  };

  return (
    <UiContext.Provider value={ui}>
      {children}
      <dialog
        ref={dialog}
        className="dialog dialog-small"
        aria-labelledby="confirm-title"
        onCancel={(e) => {
          e.preventDefault();
          answer(false);
        }}
      >
        {ask && (
          <>
            <h2 id="confirm-title">{ask.title}</h2>
            <p>{ask.message}</p>
            <div className="dialog-actions">
              <button type="button" className="btn" onClick={() => answer(false)}>
                Quay lại
              </button>
              <button type="button" className={`btn ${ask.danger ? 'btn-danger' : 'btn-main'}`} onClick={() => answer(true)}>
                {ask.action}
              </button>
            </div>
          </>
        )}
      </dialog>
      <p className="sr-only" role="status" aria-live="polite">
        {message?.text}
      </p>
      <div ref={toasts} popover="manual" className="toasts" aria-hidden="true">
        {message && (
          <div key={message.key} className={`toast toast-${message.kind}`}>
            {message.text}
          </div>
        )}
      </div>
    </UiContext.Provider>
  );
}

/* Dữ liệu của phòng đang mở */

export interface VisitDraft {
  date: string;
  technician: string;
  note: string;
  /** Số máy đã làm theo loại máy, giữ nguyên chữ đang gõ. */
  done: Record<number, string>;
}

interface Workbook {
  dept: Dept;
  data: DeptData;
  projects: Map<number, Project>;
  types: Map<number, MachineType>;
  /** Lần bảo trì gần nhất của từng dự án. */
  lastVisit: Map<number, Visit>;
  /** Bảo trì tháng này của một dự án: đã làm mấy máy, còn mấy máy. */
  service: (projectId: number) => MonthStatus;
  /** Số thứ tự trong sổ. Lọc hay xếp lại bảng thì số này không đổi. */
  stt: Map<number, number>;
  /** Ô đã gõ mà chưa lưu ở bảng bảo trì tháng, giữ lại khi đổi sheet. Khóa: "yyyy-mm|id dự án". */
  drafts: Record<string, VisitDraft>;
  setDrafts: React.Dispatch<React.SetStateAction<Record<string, VisitDraft>>>;
  /** Gửi lệnh ghi, tải lại số liệu, báo kết quả. Trả về true nếu đã lưu. */
  save: (path: string, method: 'POST' | 'PUT' | 'DELETE', body: object | undefined, done: string) => Promise<boolean>;
}
const WorkbookContext = createContext<Workbook>(null!);
const keptDrafts: Partial<Record<Dept, Workbook['drafts']>> = {};
export const useWorkbook = () => useContext(WorkbookContext);

export function WorkbookProvider({ dept, children }: { dept: Dept; children: ReactNode }) {
  const ui = useUi();
  const [data, setData] = useState<DeptData | null>(null);
  const [error, setError] = useState('');
  const [drafts, setDrafts] = useState<Record<string, VisitDraft>>(() => keptDrafts[dept] ?? {});

  const load = useCallback(async () => {
    setData(await api<DeptData>(`/${dept}/data`));
    setError('');
  }, [dept]);

  useEffect(() => {
    load().catch((e) => setError(messageOf(e)));
  }, [load]);

  useEffect(() => {
    keptDrafts[dept] = drafts;
  }, [dept, drafts]);

  const hasDrafts = Object.keys(drafts).length > 0;
  useEffect(() => {
    if (!hasDrafts) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasDrafts]);

  const save = useCallback<Workbook['save']>(
    async (path, method, body, done) => {
      const send = (force: boolean) =>
        method === 'DELETE'
          ? api(`/${dept}${path}${force ? '?force=1' : ''}`, method)
          : api(`/${dept}${path}`, method, force ? { ...body, force } : (body ?? {}));
      try {
        try {
          await send(false);
        } catch (e) {
          if (!(e instanceof ApiError) || e.code !== 'negative') throw e;
          const ok = await ui.confirm({
            title: 'Số máy bị âm',
            message: `${e.message} Kiểm tra lại số lượng, hoặc vẫn lưu nếu bạn sẽ bổ sung dòng lắp còn thiếu.`,
            action: 'Vẫn lưu',
            danger: true,
          });
          if (!ok) return false;
          await send(true);
        }
      } catch (e) {
        ui.toast(messageOf(e), 'error');
        return false;
      }
      ui.toast(done);
      await load().catch((e) => ui.toast(`Đã lưu, nhưng chưa tải lại được số mới: ${messageOf(e)}`, 'error'));
      return true;
    },
    [dept, load, ui],
  );

  const value = useMemo(
    () =>
      data && {
        dept,
        data,
        projects: new Map(data.projects.map((p) => [p.id, p])),
        types: new Map(data.types.map((t) => [t.id, t])),
        // visits xếp mới nhất trước, nên ghi đè từ cuối lên đầu.
        lastVisit: new Map([...data.visits].reverse().map((v) => [v.project_id, v])),
        service: monthStatus(data.journal, data.visits, thisMonth()),
        stt: new Map(data.projects.map((p, i) => [p.id, i + 1])),
        drafts,
        setDrafts,
        save,
      },
    [dept, data, drafts, save],
  );

  if (error && !data) {
    return (
      <div className="center-note">
        <p>{error}</p>
        <button type="button" className="btn btn-main" onClick={() => load().catch((e) => setError(messageOf(e)))}>
          Tải lại
        </button>
      </div>
    );
  }
  if (!value) return <div className="center-note">Đang mở sổ…</div>;
  return <WorkbookContext.Provider value={value}>{children}</WorkbookContext.Provider>;
}

export const placeName = (e: Pick<Entry, 'project_id' | 'place'>, projects: Map<number, Project>) =>
  e.project_id !== null ? (projects.get(e.project_id)?.name ?? '') : e.place;
