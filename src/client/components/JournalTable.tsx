import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { locKey, purposeOf, signed } from '../../shared/calc.ts';
import type { Action, Entry } from '../../shared/types.ts';
import { plusMinus, viDate, weekday } from '../format.ts';
import { useOpenPanel } from '../panels.tsx';
import { placeName, useUi, useWorkbook } from '../store.tsx';
import { ProjectName } from './Name.tsx';

const PAGE = 100;

const tone = (a: Action) => (a.startsWith('Đổi') ? 'swap' : signed({ action: a, qty: 1 }) > 0 ? 'in' : 'out');

/**
 * Danh sách phát sinh, mới nhất trước. history: mọi dòng của dự án đang xem;
 * có history thì bỏ cột dự án và thêm cột số máy còn lại sau từng dòng.
 * compact: bản xem nhanh cho chỗ hẹp, gộp serial, người, ghi chú vào một dòng nhỏ, không có nút sửa.
 * Không có history thì gom theo ngày, mỗi ngày một dòng tiêu đề.
 */
export function JournalTable({ entries, history, compact, empty }: { entries: Entry[]; history?: Entry[]; compact?: boolean; empty: string }) {
  const single = !!history;
  const { dept, projects, types, save } = useWorkbook();
  const openPanel = useOpenPanel();
  const ui = useUi();
  const [limit, setLimit] = useState(PAGE);

  // Tồn của đúng loại máy + mục đích đó ngay sau từng dòng.
  const after = useMemo(() => {
    const out = new Map<number, number>();
    const left = new Map<string, number>();
    for (const e of [...(history ?? [])].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)) {
      const key = `${locKey(e)}|${e.type_id}|${purposeOf(e)}`;
      left.set(key, (left.get(key) ?? 0) + signed(e));
      out.set(e.id, left.get(key)!);
    }
    return out;
  }, [history]);

  if (!entries.length) return <p className="empty">{empty}</p>;

  const remove = async (e: Entry) => {
    const what = `${viDate(e.date)}: ${e.action}, ${e.qty} máy ${types.get(e.type_id)?.code}`;
    const ok = await ui.confirm({
      title: 'Xóa dòng nhật ký này?',
      message: `${what}. ${e.swap_id ? 'Dòng còn lại của lần đổi máy này vẫn giữ nguyên. ' : ''}Xóa rồi không lấy lại được.`,
      action: 'Xóa dòng',
      danger: true,
    });
    if (ok) await save(`/journal/${e.id}`, 'DELETE', undefined, 'Đã xóa dòng nhật ký.');
  };

  const shown = entries.slice(0, limit);
  const perDay = new Map<string, number>();
  for (const e of entries) perDay.set(e.date, (perDay.get(e.date) ?? 0) + 1);
  // Cột chưa ai ghi gì thì không chiếm chỗ.
  const hasPerson = !compact && entries.some((e) => e.person || e.note);
  const columns = hasPerson ? 7 : 6;

  return (
    <>
      <table className="grid cards journal">
        <thead>
          <tr>
            {single && <th>Ngày</th>}
            <th>Hành động</th>
            <th className="num">Số lượng</th>
            <th className={compact ? 'note' : ''}>Loại máy</th>
            {single && !compact && <th className="num">Còn lại</th>}
            {!single && <th className="wide">Dự án / Nơi đặt</th>}
            {hasPerson && <th className="note">Người thực hiện, ghi chú</th>}
            {!compact && <th className="slip-col">Phiếu, biên bản</th>}
            {!compact && (
              <th>
                <span className="sr-only">Sửa, xóa</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {shown.map((e, i) => {
            const t = tone(e.action);
            return (
              <Fragment key={e.id}>
                {!single && shown[i - 1]?.date !== e.date && (
                  <tr className="day">
                    <th colSpan={columns} scope="rowgroup">
                      {viDate(e.date)}{' '}
                      <span>
                        {weekday(e.date)}, {perDay.get(e.date)} dòng
                      </span>
                    </th>
                  </tr>
                )}
                <tr>
                  {single && <td className="nowrap strong">{viDate(e.date)}</td>}
                  <td className="nowrap">
                    <span className={`act act-${t}`}>{e.action}</span>
                  </td>
                  <td className={`num strong big act-${t}`}>{plusMinus(signed(e))}</td>
                  <td className="strong" title={types.get(e.type_id)?.name}>
                    {types.get(e.type_id)?.code}
                    {!compact && e.serial && <span className="sub">Serial {e.serial}</span>}
                    {compact && <span className="sub">{[e.serial, e.person, e.ref, e.slip, e.slip_note, e.note].filter(Boolean).join(', ')}</span>}
                  </td>
                  {single && !compact && (
                    <td className="num" data-label="Còn lại">
                      {after.get(e.id)}
                    </td>
                  )}
                  {!single && (
                    <td>
                      {e.project_id !== null ? (
                        <>
                          <Link className="code" to={`/${dept}/nhat-ky?da=${e.project_id}`}>
                            {projects.get(e.project_id)?.code}
                          </Link>{' '}
                          <ProjectName name={placeName(e, projects)} />
                        </>
                      ) : (
                        <>
                          {e.place} <span className="muted">ngoài dự án</span>
                        </>
                      )}
                    </td>
                  )}
                  {hasPerson && (
                    <td>
                      {e.person}
                      {e.note && <span className="sub pre">{e.note}</span>}
                    </td>
                  )}
                  {!compact && (
                    <td className="slip-col">
                      <SlipCell entry={e} onOpen={() => openPanel({ kind: 'slip', entry: e })} />
                    </td>
                  )}
                  {!compact && (
                    <td className="row-actions">
                      <button type="button" onClick={() => openPanel({ kind: 'edit-entry', entry: e })}>
                        Sửa
                      </button>
                      <button type="button" className="del" onClick={() => void remove(e)}>
                        Xóa
                      </button>
                    </td>
                  )}
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
      {entries.length > limit && (
        <button type="button" className="btn more" onClick={() => setLimit(limit + PAGE)}>
          Xem thêm {Math.min(PAGE, entries.length - limit)} dòng (còn {entries.length - limit})
        </button>
      )}
    </>
  );
}

/** Tình trạng phiếu, bấm vào để cập nhật khi nhận được. */
function SlipCell({ entry: e, onOpen }: { entry: Entry; onOpen: () => void }) {
  return (
    <>
      {e.ref && <span className="slip-ref">{e.ref}</span>}
      {e.slip === 'Đã nhận phiếu' && (
        <button type="button" className="tag tag-on slip" title="Sửa thông tin phiếu" onClick={onOpen}>
          Nhận phiếu {viDate(e.slip_date)}
        </button>
      )}
      {e.slip === 'Chưa có phiếu' && (
        <button type="button" className="tag tag-warn slip" title="Bấm khi đã nhận được phiếu" onClick={onOpen}>
          Chưa có phiếu <u>Cập nhật</u>
        </button>
      )}
      {!e.slip && (
        <button type="button" className="slip-add" onClick={onOpen}>
          Ghi phiếu
        </button>
      )}
      {e.slip_note && <span className="sub">{e.slip_note}</span>}
    </>
  );
}
