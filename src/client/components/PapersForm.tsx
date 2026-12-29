import { useState } from 'react';
import { ACTIONS } from '../../shared/types.ts';
import type { Entry } from '../../shared/types.ts';
import { viDate } from '../format.ts';
import { placeName, useWorkbook } from '../store.tsx';
import { Drawer } from './Drawer.tsx';
import { ProjectName } from './Name.tsx';
import { PaperFields } from './PaperFields.tsx';

/** Cập nhật giấy tờ của một dòng đã ghi, mở từ Nhật ký khi nhận được. */
export function PapersForm({ entry: e, onClose }: { entry: Entry; onClose: () => void }) {
  const { data, projects, types, save } = useWorkbook();
  const [papers, setPapers] = useState(e.papers);
  const same = data.journal.filter((x) => x.id === e.id || (e.slip_group && x.slip_group === e.slip_group));
  return (
    <Drawer title="Cập nhật giấy tờ" onClose={onClose}>
      <form
        className="drawer-form"
        onSubmit={async (ev) => {
          ev.preventDefault();
          if (await save(`/journal/${e.id}/papers`, 'PUT', { papers }, 'Đã cập nhật giấy tờ.')) onClose();
        }}
      >
        <div className="drawer-body">
          <div className="drawer-target">
            {e.project_id !== null && <b className="code">{projects.get(e.project_id)?.code} </b>}
            <ProjectName name={placeName(e, projects)} />
            <span className="sub">
              {viDate(e.date)}, {ACTIONS[e.action].label.toLowerCase()}: {same.map((x) => `${x.qty} ${types.get(x.type_id)?.code}`).join(', ')}
            </span>
          </div>
          <PaperFields title="Giấy tờ" value={papers} onChange={setPapers} />
        </div>
        <div className="drawer-foot">
          <button className="btn btn-main">Lưu giấy tờ</button>
          <button type="button" className="btn" onClick={onClose}>
            Đóng
          </button>
        </div>
      </form>
    </Drawer>
  );
}
