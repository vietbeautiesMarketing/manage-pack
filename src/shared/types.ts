export type Dept = 'pkd1' | 'pkd2';
export const DEPTS: Dept[] = ['pkd1', 'pkd2'];

export type Purpose = 'Hợp đồng' | 'Trưng bày' | 'Test';

// Dấu +/- theo góc nhìn của dự án, đúng công thức trong file Excel:
// tồn = Lắp - Thu + Đổi về - Đổi đi.
export const ACTIONS = {
  'Tồn đầu kỳ hợp đồng': { purpose: 'Hợp đồng', sign: 1 },
  'Lắp hợp đồng': { purpose: 'Hợp đồng', sign: 1 },
  'Thu hợp đồng': { purpose: 'Hợp đồng', sign: -1 },
  'Đổi đi hợp đồng': { purpose: 'Hợp đồng', sign: -1 },
  'Đổi về hợp đồng': { purpose: 'Hợp đồng', sign: 1 },
  'Lắp trưng bày': { purpose: 'Trưng bày', sign: 1 },
  'Thu trưng bày': { purpose: 'Trưng bày', sign: -1 },
  'Lắp test': { purpose: 'Test', sign: 1 },
  'Thu test': { purpose: 'Test', sign: -1 },
} as const satisfies Record<string, { purpose: Purpose; sign: 1 | -1 }>;

export type Action = keyof typeof ACTIONS;
export const ACTION_NAMES = Object.keys(ACTIONS) as Action[];

export interface Project {
  id: number;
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
  ref: string;
  note: string;
  swap_id: string | null;
}

export interface VisitLine {
  type_id: number;
  counted: number;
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

export interface DeptData {
  projects: Project[];
  deletedProjects: { id: number; code: string; name: string; deleted_at: string }[];
  types: MachineType[];
  journal: Entry[];
  visits: Visit[];
}
