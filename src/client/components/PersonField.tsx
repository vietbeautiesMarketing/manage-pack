import { useId, useState } from 'react';
import { cleanName, sameName } from '../../shared/names.ts';
import { useWorkbook } from '../store.tsx';
import { Segments } from './Segments.tsx';

export const ROLES = { technician: 'Kỹ thuật viên', manager: 'Người phụ trách' } as const;
export type Role = keyof typeof ROLES;
const ROLE_LABELS = Object.values(ROLES);
const ADD = ' thêm';

/** Chọn người trong danh sách nhân viên. Người chưa có thì thêm ngay tại chỗ, lần sau chỉ việc chọn. */
export function PersonField(props: {
  label: string;
  /** any: ai làm cũng được, hiện cả hai nhóm. */
  role: Role | 'any';
  value: string;
  onChange: (name: string) => void;
}) {
  const { label, role, value, onChange } = props;
  const { data, save } = useWorkbook();
  const uid = useId();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [as, setAs] = useState<Role>(role === 'manager' ? 'manager' : 'technician');
  const [busy, setBusy] = useState(false);

  const groups = (role === 'any' ? (['technician', 'manager'] as const) : [role]).map((r) => ({
    role: r,
    people: data.staff.filter((s) => s[r] && !(role === 'any' && r === 'manager' && s.technician)),
  }));
  const listed = groups.some((g) => g.people.some((s) => s.name === value));

  async function add() {
    const clean = cleanName(name);
    if (!clean) return;
    const found = data.staff.find((s) => sameName(s.name, clean));
    const ready = found && (role === 'any' || found[role]);
    setBusy(true);
    const ok =
      ready ||
      (found
        ? await save(`/staff/${found.id}`, 'PUT', { ...found, [as]: true }, `Đã thêm vai trò ${ROLES[as].toLowerCase()} cho ${found.name}.`)
        : await save('/staff', 'POST', { name: clean, technician: as === 'technician', manager: as === 'manager' }, `Đã thêm ${clean} vào danh sách nhân viên.`));
    setBusy(false);
    if (!ok) return;
    onChange(found?.name ?? clean);
    setAdding(false);
    setName('');
  }

  if (adding) {
    return (
      <div className="field person-add">
        <label htmlFor={uid}>{label} mới</label>
        <input
          id={uid}
          autoFocus
          maxLength={200}
          placeholder="Họ và tên"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void add();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setAdding(false);
            }
          }}
        />
        {role === 'any' && (
          <Segments label="Vai trò" options={ROLE_LABELS} value={ROLES[as]} onChange={(l) => setAs(l === ROLES.manager ? 'manager' : 'technician')} />
        )}
        <div className="person-actions">
          <button type="button" className="btn-text" disabled={busy || !name.trim()} onClick={() => void add()}>
            {busy ? 'Đang thêm…' : 'Thêm vào danh sách'}
          </button>
          <button type="button" className="btn-text" onClick={() => setAdding(false)}>
            Hủy
          </button>
        </div>
      </div>
    );
  }
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => (e.target.value === ADD ? setAdding(true) : onChange(e.target.value))}>
        <option value="">Chọn người</option>
        {value && !listed && <option value={value}>{value}</option>}
        {groups.map(
          (g) =>
            g.people.length > 0 && (
              <optgroup key={g.role} label={ROLES[g.role]}>
                {g.people.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </optgroup>
            ),
        )}
        <option value={ADD}>+ Thêm người mới…</option>
      </select>
    </label>
  );
}
