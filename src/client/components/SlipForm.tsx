import { useState } from 'react';
import type { Entry, Paper } from '../../shared/types.ts';
import { today, viDate } from '../format.ts';
import { placeName, useWorkbook } from '../store.tsx';
import { Drawer } from './Drawer.tsx';
import { ProjectName } from './Name.tsx';
import { PaperFields } from './PaperFields.tsx';

/** Cập nhật phiếu của một dòng đã ghi. Đang chờ phiếu thì mở ra là sẵn "Đã nhận", ngày hôm nay. */
export function SlipForm({ entry: e, onClose }: { entry: Entry; onClose: () => void }) {
  const { data, projects, types, save } = useWorkbook();
  const [paper, setPaper] = useState<Paper>({
    ref: e.ref,
    slip_note: e.slip_note,
    ...(e.slip === 'Chưa có phiếu' ? { slip: 'Đã nhận phiếu', slip_date: today() } : { slip: e.slip || 'Chưa có phiếu', slip_date: e.slip_date }),
  });
  const same = data.journal.filter((x) => x.id === e.id || (e.slip_group && x.slip_group === e.slip_group));
  return (
    <Drawer title="Cập nhật phiếu" onClose={onClose}>
      <form
        className="drawer-form"
        onSubmit={async (ev) => {
          ev.preventDefault();
          if (await save(`/journal/${e.id}/slip`, 'PUT', paper, 'Đã cập nhật phiếu.')) onClose();
        }}
      >
        <div className="drawer-body">
          <div className="drawer-target">
            {e.project_id !== null && <b className="code">{projects.get(e.project_id)?.code} </b>}
            <ProjectName name={placeName(e, projects)} />
            <span className="sub">
              {viDate(e.date)}, {e.action.toLowerCase()}: {same.map((x) => `${x.qty} ${types.get(x.type_id)?.code}`).join(', ')}
            </span>
          </div>
          <PaperFields title="Phiếu, biên bản" value={paper} onChange={setPaper} />
        </div>
        <div className="drawer-foot">
          <button className="btn btn-main">Lưu phiếu</button>
          <button type="button" className="btn" onClick={onClose}>
            Đóng
          </button>
        </div>
      </form>
    </Drawer>
  );
}
