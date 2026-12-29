/** Tên người: bỏ khoảng trắng thừa, dùng một kiểu dấu duy nhất để so sánh được. */
export const cleanName = (s: string) => s.normalize('NFC').trim().replace(/\s+/g, ' ');
export const sameName = (a: string, b: string) => cleanName(a).toLocaleLowerCase('vi') === cleanName(b).toLocaleLowerCase('vi');
