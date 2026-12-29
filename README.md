# Quản lý máy Miyako Home

Web theo dõi máy phun tinh dầu đang đặt ở khách hàng của PKD1 và PKD2, thay cho hai file Excel.

| Phần | Tên trên Cloudflare | Cấu hình |
| --- | --- | --- |
| Page: giao diện, gắn tên miền | `miyako-quan-ly-may-web` | `wrangler.jsonc`, `functions/api` |
| Worker: API, đăng nhập | `miyako-quan-ly-may` | `wrangler.worker.jsonc`, `src/worker` |
| Database D1 | `miyako-may-db` | `migrations/` |

Trình duyệt chỉ nói chuyện với Page. Page chuyển `/api/*` sang Worker qua kết nối nội bộ, nên thêm tên miền mới
vào Page là chạy ngay, không phải sửa code.

> Repo này công khai. Dữ liệu khách hàng chỉ nằm trong D1 và thư mục `data/` (đã chặn trong `.gitignore`).
> Không commit file Excel, CSV hay `data/seed.sql`.

## Các sheet

| Sheet | Dùng để |
| --- | --- |
| Tổng hợp | Chọn mã dự án để xem thông tin và số máy hiện tại. Không chọn thì xem bảng tất cả dự án. |
| Nhật ký | Ghi lắp, thu hồi, đổi máy, kèm giấy tờ (phiếu, biên bản, phụ lục, hợp đồng). Chọn mã dự án để xem mọi thay đổi của dự án đó. |
| Bảo trì | Ghi ngày và số máy đã bảo trì của cả phòng theo tháng, báo dự án còn sót máy. Chọn mã dự án để xem mọi ngày đã bảo trì. |
| Trưng bày & Test | Máy trưng bày, máy test đang ở ngoài, để bao lâu, thu về. |
| Theo dõi tháng | Tổng lắp, thu, đổi theo loại máy trong một tháng. |
| Dự án, Loại máy | Danh mục, thêm, sửa, xóa. Dự án đã xóa có thể khôi phục. STT là số của hợp đồng: các điểm cùng hợp đồng dùng chung một số. |
| Nhân viên | Kỹ thuật viên và người phụ trách để chọn khi ghi, chung cho hai phòng. Sửa tên thì các dòng đã ghi đổi theo. |

Số máy hiện tại = Tồn đầu kỳ + Lắp − Thu + Đổi đi − Đổi về. "Đổi đi" là máy mới công ty giao cho khách, "Đổi về" là máy
cũ thu về công ty (file Excel cũ tính ngược lại). Công thức nằm trong `src/shared/calc.ts`, dấu của từng hành động trong `src/shared/types.ts`.

Máy còn chưa bảo trì trong tháng = số máy theo sổ − số máy đã làm ở các lần ghé trong tháng, tính riêng từng loại máy.
Lần ghé không ghi số máy đã làm thì coi như làm hết.

Các dòng nhật ký ghi cùng lúc dùng chung một bộ giấy tờ (bảng `papers`, nối bằng `slip_group`). Đổi máy có hai bộ:
đổi đi và đổi về.

Khi đổi cách trình duyệt gửi dữ liệu lên API thì tăng `API_VERSION` trong `src/shared/types.ts`: trang đang mở từ bản cũ
sẽ được nhắc tải lại chứ không lưu thiếu.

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

**Page** nối với repo này: push lên nhánh `main` là tự build (`npm run build`) và lên web.

**Worker** đưa lên bằng tay khi có sửa trong `src/worker` hoặc `src/shared`:

```bash
npm run db:migrate:remote   # khi có file mới trong migrations/
npm run deploy:worker
```

Đặt hoặc đổi mật khẩu đăng nhập (đổi xong mọi người phải đăng nhập lại):

```bash
npm run mat-khau
```

Thêm tên miền: Cloudflare > Workers & Pages > `miyako-quan-ly-may-web` > Custom domains > Set up a custom domain.

## Nạp dữ liệu từ Excel (chỉ làm một lần, khi D1 còn trống)

```bash
python3 scripts/import_excel.py <file PKD1.xlsx> <file KD2.xlsx>   # cần: pip install openpyxl
npx wrangler d1 execute miyako-may-db --remote -c wrangler.worker.jsonc --file data/seed.sql
```

Chỉ nạp lại số lượng máy ban đầu (dự án và loại máy đã có sẵn trong D1):

```bash
npx wrangler d1 execute miyako-may-db --remote -c wrangler.worker.jsonc --file data/so-luong-goc.sql
```

## Sao lưu

```bash
npx wrangler d1 export miyako-may-db --remote -c wrangler.worker.jsonc --output data/backup.sql
```
