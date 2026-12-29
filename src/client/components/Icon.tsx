/** Bộ biểu tượng nét mảnh, vẽ trên khung 24. */
const PATHS = {
  layers: 'M12 4 3.5 8.5 12 13l8.5-4.5L12 4ZM4 12.5l8 4.3 8-4.3M4 16.2l8 4.3 8-4.3',
  book: 'M6 4h12v16H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8 4v16M11 9h4M11 13h4',
  wrench: 'M14.8 6.2a4 4 0 0 0-5.3 5L4 16.7 7.3 20l5.5-5.5a4 4 0 0 0 5-5.3l-2.7 2.7-2.6-.4-.4-2.6 2.7-2.7Z',
  store: 'M4 10v10h16V10M3 10l2-6h14l2 6M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M10 20v-5h4v5',
  calendar: 'M5 6h14v14H5zM5 10.5h14M9 3.5V8M15 3.5V8',
  building: 'M5 20V4h9v16M14 9h5v11M3 20h18M8 8h3M8 12h3M8 16h3',
  machine: 'M8 9h8v11H8zM10 9V6h4v3M12 3v.01M8 4.5v.01M16 4.5v.01M10.5 13h3',
  people: 'M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5M15.5 5.4a3 3 0 0 1 0 5.2M17 14.3c2 .6 3.5 2.4 3.5 4.7',
  search: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12ZM15.5 15.5 20 20',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  edit: 'M5 19h3.5L19 8.5 15.5 5 5 15.5V19ZM13 7.5l3.5 3.5',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  exit: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9',
  up: 'M12 18V6M7 11l5-5 5 5',
  down: 'M12 6v12M7 13l5 5 5-5',
  alert: 'M12 4 2.8 20h18.4L12 4ZM12 10v4.5M12 17.2v.01',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
