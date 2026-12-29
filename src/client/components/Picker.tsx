import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { MachineType, Project } from '../../shared/types.ts';
import { matches } from '../format.ts';
import { Icon } from './Icon.tsx';
import { MachineName, ProjectName } from './Name.tsx';

interface Option {
  id: number;
  code: string;
  text: string;
  view: ReactNode;
  sub?: string;
  hint?: string;
  search: string;
}

interface PickerProps {
  label: string;
  hideLabel?: boolean;
  options: Option[];
  value: number | null;
  onChange: (id: number | null) => void;
  placeholder: string;
  autoFocus?: boolean;
  className?: string;
  searchIcon?: boolean;
}

const LIMIT = 60;

/** Ô gõ để tìm rồi chọn. Mũi tên lên/xuống, Enter để chọn, Esc để đóng. */
function Picker({ label, hideLabel, options, value, onChange, placeholder, autoFocus, className = '', searchIcon }: PickerProps) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const selected = options.find((o) => o.id === value);

  const found = useMemo(() => (query ? options.filter((o) => matches(o.search, query)) : options), [options, query]);
  const shown = found.slice(0, LIMIT);

  useEffect(() => {
    list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const close = () => {
    setOpen(false);
    setQuery('');
    setActive(0);
  };
  const choose = (o: Option) => {
    onChange(o.id);
    close();
  };

  return (
    <div className={`picker ${className}`}>
      <label htmlFor={uid} className={hideLabel ? 'sr-only' : undefined}>
        {label}
      </label>
      <div className={`picker-box ${searchIcon ? 'with-icon' : ''}`}>
        {searchIcon && <Icon name="search" />}
        <input
          ref={input}
          id={uid}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${uid}-list`}
          aria-activedescendant={open && shown[active] ? `${uid}-${shown[active].id}` : undefined}
          autoComplete="off"
          autoFocus={autoFocus}
          placeholder={selected ? selected.code : placeholder}
          value={open ? query : (selected?.code ?? '')}
          title={selected?.text}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={close}
          onChange={(e) => {
            setOpen(true);
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setOpen(true);
              const step = e.key === 'ArrowDown' ? 1 : -1;
              setActive((i) => Math.max(0, Math.min(shown.length - 1, i + step)));
            } else if (e.key === 'Enter' && open) {
              e.preventDefault();
              if (shown[active]) choose(shown[active]);
            } else if (e.key === 'Escape' && open) {
              e.stopPropagation();
              e.preventDefault();
              close();
            }
          }}
        />
        {selected && (
          <button
            type="button"
            className="picker-clear"
            aria-label={`Bỏ chọn ${selected.code}`}
            onClick={() => {
              onChange(null);
              input.current?.focus();
            }}
          >
            <Icon name="close" size={18} />
          </button>
        )}
      </div>
      {open && (
        <ul ref={list} id={`${uid}-list`} role="listbox" aria-label={label}>
          {shown.map((o, i) => (
            <li
              key={o.id}
              id={`${uid}-${o.id}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onMouseMove={() => setActive(i)}
              onClick={() => choose(o)}
            >
              <b>{o.code}</b>
              <span>
                {o.view}
                {o.sub && <span className="sub">{o.sub}</span>}
              </span>
              {o.hint && <em>{o.hint}</em>}
            </li>
          ))}
          {!found.length && <li className="picker-empty">Không có kết quả cho “{query}”.</li>}
          {found.length > LIMIT && <li className="picker-empty">Còn {found.length - LIMIT} kết quả nữa. Gõ thêm để lọc.</li>}
        </ul>
      )}
    </div>
  );
}

export function ProjectPicker(props: {
  label: string;
  projects: Project[];
  value: number | null;
  onChange: (id: number | null) => void;
  className?: string;
  hideLabel?: boolean;
  searchIcon?: boolean;
  placeholder?: string;
}) {
  const { projects, placeholder = 'Gõ mã hoặc tên', ...rest } = props;
  const options = useMemo(
    () =>
      projects.map((p) => ({
        id: p.id,
        code: p.code,
        text: p.name,
        view: <ProjectName name={p.name} />,
        sub: p.address,
        search: `${p.code} ${p.name} ${p.contract_no} ${p.address}`,
      })),
    [projects],
  );
  return <Picker {...rest} options={options} placeholder={placeholder} />;
}

export function TypePicker(props: {
  label: string;
  hideLabel?: boolean;
  types: MachineType[];
  /** Số máy đang có, để đưa loại đang có lên đầu khi thu hồi. */
  onHand?: Map<number, number>;
  value: number | null;
  onChange: (id: number | null) => void;
}) {
  const { types, onHand, ...rest } = props;
  const options = useMemo(() => {
    const has = (t: MachineType) => (onHand?.get(t.id) ?? 0) > 0;
    const ordered = onHand ? [...types.filter(has), ...types.filter((t) => !has(t))] : types;
    return ordered.map((t) => ({
      id: t.id,
      code: t.code,
      text: t.name,
      view: <MachineName name={t.name} />,
      hint: onHand && has(t) ? `đang có ${onHand.get(t.id)}` : undefined,
      search: `${t.code} ${t.name}`,
    }));
  }, [types, onHand]);
  return <Picker {...rest} options={options} placeholder="Chọn loại máy" />;
}
