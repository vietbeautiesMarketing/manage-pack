import { PAPER_KINDS } from '../shared/types.ts';
import type { Entry, Paper, PaperKind } from '../shared/types.ts';

export const pad = (n: number) => String(n).padStart(2, '0');

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const thisMonth = () => today().slice(0, 7);
export const viDate = (iso: string) => iso.split('-').reverse().join('/');
const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
export const weekday = (iso: string) => WEEKDAYS[new Date(`${iso}T00:00:00`).getDay()];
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

/** Ô số máy gõ đúng là số nguyên từ 0. */
export const isCount = (s: string) => /^\d+$/.test(s.trim());
export const plusMinus = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/* Tên dài: tách phần loại hình công ty ra khỏi phần tên riêng */

const FORMS = 'ĐỊA ĐIỂM KINH DOANH|DOANH NGHIỆP TƯ NHÂN|CHI NHÁNH|CÔNG TY|CTY|HỘ KINH DOANH|HKD|NGÂN HÀNG';
const COMMON = `${FORMS}|TNHH|CỔ PHẦN|CP|MTV|MỘT THÀNH VIÊN|THƯƠNG MẠI|DỊCH VỤ|SẢN XUẤT|ĐẦU TƯ|PHÁT TRIỂN|XÂY DỰNG|TẬP ĐOÀN|QUỐC TẾ|TMDV|TM|DV|SX|VÀ|&`;
const PREFIX = new RegExp(`^(?=(?:${FORMS})\\s)(?:(?:${COMMON})(?=[\\s\\-–])[\\s\\-–]*)+`, 'iu');

const splitAt = (s: string, re: RegExp): [string, string] => {
  const cut = re.exec(s)?.[0].length ?? 0;
  return s.length - cut < 2 ? ['', s] : [s.slice(0, cut), s.slice(cut)];
};
export const splitName = (name: string) => splitAt(name.normalize('NFC'), PREFIX);
export const splitMachine = (name: string) => splitAt(name.normalize('NFC'), /^Máy phun tinh dầu\s+(?:MIYAKO HOME\s+)?/iu);

/* Giấy tờ và hợp đồng đang chờ xử lý */

/** Số giấy tờ còn thiếu, tính riêng một loại nếu có kind. Nhiều dòng chung một bộ giấy tờ chỉ tính một. */
export const missingPapers = (entries: Entry[], kind?: PaperKind) =>
  new Set(
    entries.flatMap((e) => e.papers.filter((p) => p.state === 'Chưa có' && (!kind || p.kind === kind)).map((p) => `${e.slip_group ?? e.id}|${p.kind}`)),
  ).size;

/** Các loại giấy tờ đang ở một tình trạng, theo thứ tự cố định. */
export const papersIn = (e: Entry, state: Paper['state']) => PAPER_KINDS.map((k) => e.papers.find((p) => p.kind === k && p.state === state)).filter((p) => p !== undefined);

/** Số tiếp theo cho hợp đồng mới. Điểm mới của hợp đồng cũ thì người nhập sửa lại thành số của hợp đồng đó. */
export const nextStt = (projects: { stt: number | null }[]) => Math.max(0, ...projects.map((p) => p.stt ?? 0)) + 1;

export const SOON_DAYS = 60;
export const isRetired = (p: { status: string }) => fold(p.status).startsWith('thu hoi');

/** Ngày kết thúc dạng yyyy-mm-dd; '' nếu ô đó ghi chữ như "vô hạn". */
export function endIso(p: { end_date: string }) {
  const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(p.end_date);
  return m ? `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}` : '';
}

/** Hợp đồng đã quá hoặc sắp tới ngày kết thúc. Dự án đã thu hồi thì không nhắc. */
export function contractAlert(p: { status: string; end_date: string }) {
  const iso = endIso(p);
  if (!iso || isRetired(p)) return null;
  const left = -daysSince(iso);
  if (left > SOON_DAYS) return null;
  return left < 0 ? { over: true, text: `quá ${-left} ngày` } : { over: false, text: left ? `còn ${left} ngày` : 'hết hạn hôm nay' };
}
