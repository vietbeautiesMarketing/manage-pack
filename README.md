# Quản lý máy Miyako Home

Web theo dõi máy phun tinh dầu đang đặt ở khách hàng của PKD1 và PKD2, thay cho hai file Excel.
Chạy trên Cloudflare Workers, dữ liệu nằm trong Cloudflare D1.

> Repo này công khai. Dữ liệu khách hàng chỉ nằm trong D1 và thư mục `data/` (đã chặn trong `.gitignore`).
> Không commit file Excel, CSV hay `data/seed.sql`.

## Các sheet

| Sheet | Dùng để |
| --- | --- |
| Tổng hợp | Chọn mã dự án để xem thông tin và số máy hiện tại. Không chọn thì xem bảng tất cả dự án. |
| Nhật ký | Ghi lắp, thu hồi, đổi máy. Chọn mã dự án để xem mọi thay đổi của dự án đó. |
| Bảo trì | Gõ ngày bảo trì của cả phòng theo tháng. Chọn mã dự án để xem mọi ngày đã bảo trì. |
| Trưng bày & Test | Máy trưng bày, máy test đang ở ngoài, để bao lâu, thu về. |
| Theo dõi tháng | Tổng lắp, thu, đổi theo loại máy trong một tháng. |
| Dự án, Loại máy | Danh mục, thêm, sửa, xóa. Dự án đã xóa có thể khôi phục. |

Số máy hiện tại = Tồn đầu kỳ + Lắp − Thu + Đổi về − Đổi đi. "Đổi đi" là máy cũ rời dự án, "Đổi về" là máy mới
giao cho dự án. Công thức nằm trong `src/shared/calc.ts`, dấu của từng hành động trong `src/shared/types.ts`.

## Chạy thử trên máy

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run preview
```

Mở http://localhost:8787 và đăng nhập bằng mật khẩu trong `.dev.vars`.

## Kiểm tra trước khi đưa lên

```bash
npm test && npm run typecheck
```

## Đưa lên Cloudflare

```bash
npm run db:migrate:remote   # khi có file mới trong migrations/
npm run deploy
```

Đặt hoặc đổi mật khẩu đăng nhập (đổi xong mọi người phải đăng nhập lại):

```bash
npx wrangler secret put APP_PASSWORD
```

## Nạp dữ liệu từ Excel (chỉ làm một lần, khi D1 còn trống)

```bash
python3 scripts/import_excel.py <file PKD1.xlsx> <file KD2.xlsx>   # cần: pip install openpyxl
npx wrangler d1 execute miyako-may-db --remote --file data/seed.sql
```

Chỉ nạp lại số lượng máy ban đầu (dự án và loại máy đã có sẵn trong D1):

```bash
npx wrangler d1 execute miyako-may-db --remote --file data/so-luong-goc.sql
```

## Sao lưu

```bash
npx wrangler d1 export miyako-may-db --remote --output data/backup.sql
```
