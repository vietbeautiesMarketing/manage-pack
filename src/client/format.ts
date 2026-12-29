export const pad = (n: number) => String(n).padStart(2, '0');

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const thisMonth = () => today().slice(0, 7);
export const viDate = (iso: string) => iso.split('-').reverse().join('/');
export const viMonth = (month: string) => `tháng ${Number(month.slice(5))}/${month.slice(0, 4)}`;

export const daysSince = (iso: string) =>
  Math.round((Date.parse(`${today()}T00:00:00Z`) - Date.parse(`${iso}T00:00:00Z`)) / 86_400_000);

export function ago(iso: string) {
  const n = daysSince(iso);
  if (n < 0) return `còn ${-n} ngày nữa`;
  return n === 0 ? 'hôm nay' : `${n} ngày trước`;
}

/** Bỏ dấu để gõ "phu nhuan" vẫn ra "PHÚ NHUẬN". */
export const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');

export function matches(haystack: string, query: string) {
  const h = fold(haystack);
  return fold(query)
    .split(/\s+/)
    .every((word) => h.includes(word));
}

export const plusMinus = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
