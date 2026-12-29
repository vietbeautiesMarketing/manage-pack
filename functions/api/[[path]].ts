// Page chỉ chuyển nguyên yêu cầu /api/* sang Worker qua kết nối nội bộ (khai báo trong wrangler.jsonc).
// Cookie đăng nhập nhờ vậy thuộc đúng tên miền đang mở, thêm tên miền mới không phải sửa code.
export const onRequest: PagesFunction<{ API_WORKER: Fetcher }> = ({ request, env }) =>
  env.API_WORKER.fetch(request as unknown as Request<unknown, IncomingRequestCfProperties>) as unknown as Promise<Response>;
