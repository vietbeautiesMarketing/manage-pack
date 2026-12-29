import { pad } from '../format.ts';

/** <input type="month"> không chạy trên Safari máy tính nên dùng nút và 2 ô chọn. */
export function MonthPicker({ value, onChange }: { value: string; onChange: (month: string) => void }) {
  const [y, m] = value.split('-').map(Number);
  const shift = (n: number) => {
    const d = new Date(y, m - 1 + n, 1);
    onChange(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  };
  const now = new Date().getFullYear();
  const years = [...new Set([y, ...Array.from({ length: now - 2021 }, (_, i) => now + 1 - i)])].sort((a, b) => b - a);
  return (
    <div className="month">
      <button type="button" className="btn" onClick={() => shift(-1)} aria-label="Tháng trước">
        ‹
      </button>
      <select aria-label="Tháng" value={m} onChange={(e) => onChange(`${y}-${pad(Number(e.target.value))}`)}>
        {Array.from({ length: 12 }, (_, i) => (
          <option key={i} value={i + 1}>
            Tháng {i + 1}
          </option>
        ))}
      </select>
      <select aria-label="Năm" value={y} onChange={(e) => onChange(`${e.target.value}-${pad(m)}`)}>
        {years.map((year) => (
          <option key={year}>{year}</option>
        ))}
      </select>
      <button type="button" className="btn" onClick={() => shift(1)} aria-label="Tháng sau">
        ›
      </button>
    </div>
  );
}
