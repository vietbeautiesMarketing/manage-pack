import { sum } from '../../shared/calc.ts';
import type { MonthStatus } from '../../shared/calc.ts';
import { useWorkbook } from '../store.tsx';

/** "3 OV10, 2 H2D" */
export function useMachineList() {
  const { data } = useWorkbook();
  return (m: Map<number, number>) =>
    data.types
      .filter((t) => m.get(t.id))
      .map((t) => `${m.get(t.id)} ${t.code}`)
      .join(', ');
}

/** Đã bảo trì mấy máy trên tổng số, còn sót máy nào. */
export function Serviced({ status: s }: { status: MonthStatus }) {
  const list = useMachineList();
  if (!s.total) return s.visits.length ? <span className="tag tag-on">Đã bảo trì</span> : null;
  return (
    <>
      <span className={s.visits.length ? 'strong' : 'muted'}>
        {s.total - s.remaining}/{s.total} máy
      </span>{' '}
      {s.visits.length > 0 &&
        (s.remaining ? (
          <>
            <span className="tag tag-bad">Còn {s.remaining} máy chưa làm</span>
            <span className="sub">{list(s.left)}</span>
          </>
        ) : (
          <span className="tag tag-on">Đủ</span>
        ))}
    </>
  );
}

/** Câu báo dưới các ô nhập: lưu xong thì còn bao nhiêu máy. */
export function LeftAfter({ left, over }: { left: Map<number, number>; over: string[] }) {
  const list = useMachineList();
  const n = sum(left);
  return (
    <p className={`left-after ${n ? 'some' : ''}`}>
      {n ? (
        <>
          Sau lần này <b>còn {n} máy chưa bảo trì</b>: {list(left)}.
        </>
      ) : (
        'Sau lần này là đủ, không còn máy nào chưa bảo trì.'
      )}
      {over.length > 0 && <> Số máy {over.join(', ')} nhiều hơn số còn lại theo sổ, kiểm tra lại.</>}
    </p>
  );
}
