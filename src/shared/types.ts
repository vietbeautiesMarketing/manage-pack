export type Dept = 'pkd1' | 'pkd2';
export const DEPTS: Dept[] = ['pkd1', 'pkd2'];

export const PURPOSES = ['Đang lắp', 'Trưng bày', 'Test'] as const;
export type Purpose = (typeof PURPOSES)[number];

// Dấu +/- theo góc nhìn của dự án: tồn = Lắp - Thu + Đổi đi - Đổi về.
// "Đổi đi" là máy mới công ty giao cho khách, "đổi về" là máy cũ thu về công ty (ngược với công thức trong file Excel cũ).
// Tên bên trái là tên lưu trong database, label là chữ hiện trên màn hình: máy đang lắp chưa chắc đã đủ hợp đồng.
export const ACTIONS = {
  'Tồn đầu kỳ hợp đồng': { label: 'Tồn đầu kỳ', purpose: 'Đang lắp', sign: 1 },
  'Lắp hợp đồng': { label: 'Lắp', purpose: 'Đang lắp', sign: 1 },
  'Thu hợp đồng': { label: 'Thu', purpose: 'Đang lắp', sign: -1 },
  'Đổi đi hợp đồng': { label: 'Đổi đi', purpose: 'Đang lắp', sign: 1 },
  'Đổi về hợp đồng': { label: 'Đổi về', purpose: 'Đang lắp', sign: -1 },
  'Lắp trưng bày': { label: 'Lắp trưng bày', purpose: 'Trưng bày', sign: 1 },
  'Thu trưng bày': { label: 'Thu trưng bày', purpose: 'Trưng bày', sign: -1 },
  'Lắp test': { label: 'Lắp test', purpose: 'Test', sign: 1 },
  'Thu test': { label: 'Thu test', purpose: 'Test', sign: -1 },
} as const satisfies Record<string, { label: string; purpose: Purpose; sign: 1 | -1 }>;

export type Action = keyof typeof ACTIONS;
export const ACTION_NAMES = Object.keys(ACTIONS) as Action[];

export interface Project {
  id: number;
  /** Số thứ tự hợp đồng trong sổ. Các điểm cùng hợp đồng dùng chung một số. */
  stt: number | null;
  code: string;
  name: string;
  address: string;
  contract_no: string;
  contract_date: string;
  end_date: string;
  manager: string;
  status: string;
  contract_machines: string;
  doc_note: string;
  note: string;
  acct_note: string;
}

export interface MachineType {
  id: number;
  code: string;
  name: string;
  note: string;
}

/**
 * Bản của API. Tăng lên khi đổi cách trình duyệt gửi dữ liệu: trang đang mở từ bản cũ sẽ được nhắc tải lại,
 * thay vì lưu thiếu mà không ai biết.
 */
export const API_VERSION = '6';

export const PAPER_KINDS = ['Phiếu', 'Biên bản', 'Phụ lục', 'Hợp đồng'] as const;
export type PaperKind = (typeof PAPER_KINDS)[number];
export const PAPER_STATES = ['', 'Chưa có', 'Đã nhận'] as const;

/** Một loại giấy tờ của một lần lắp, thu, đổi. */
export interface Paper {
  kind: PaperKind;
  state: (typeof PAPER_STATES)[number];
  /** Ngày nhận, chỉ có khi đã nhận. */
  date: string;
  /** Số giấy tờ hoặc ghi chú. */
  note: string;
}

export interface Entry {
  id: number;
  date: string;
  project_id: number | null;
  place: string;
  type_id: number;
  action: Action;
  qty: number;
  serial: string;
  person: string;
  note: string;
  swap_id: string | null;
  /** Các dòng ghi cùng lúc dùng chung một bộ giấy tờ. */
  slip_group: string | null;
  /** Chỉ gồm loại có ghi gì đó. */
  papers: Paper[];
}

export interface VisitLine {
  type_id: number;
  /** Số máy kỹ thuật đếm được tại chỗ; null nếu không đếm. */
  counted: number | null;
  /** Số máy đã bảo trì trong lần này; null nếu không ghi. */
  done: number | null;
}

export interface Visit {
  id: number;
  date: string;
  project_id: number;
  technician: string;
  ref: string;
  note: string;
  lines: VisitLine[];
}

export interface Staff {
  id: number;
  name: string;
  technician: boolean;
  manager: boolean;
}

export interface DeptData {
  projects: Project[];
  deletedProjects: { id: number; code: string; name: string; deleted_at: string }[];
  types: MachineType[];
  journal: Entry[];
  visits: Visit[];
  /** Dùng chung cho cả hai phòng. */
  staff: Staff[];
}
