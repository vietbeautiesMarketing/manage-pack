-- Mỗi phòng kinh doanh (dept) là một "file" riêng: dự án, loại máy, nhật ký, bảo trì.

CREATE TABLE projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dept TEXT NOT NULL CHECK (dept IN ('pkd1', 'pkd2')),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  contract_no TEXT NOT NULL DEFAULT '',
  contract_date TEXT NOT NULL DEFAULT '',   -- giữ dạng chữ: file gốc có "vô hạn", "12/2023"...
  end_date TEXT NOT NULL DEFAULT '',
  manager TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  contract_machines TEXT NOT NULL DEFAULT '',
  doc_note TEXT NOT NULL DEFAULT '',        -- phiếu bảo hành, phụ lục
  note TEXT NOT NULL DEFAULT '',
  acct_note TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);
CREATE UNIQUE INDEX projects_code ON projects (dept, code) WHERE deleted_at IS NULL;

CREATE TABLE machine_types (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dept TEXT NOT NULL CHECK (dept IN ('pkd1', 'pkd2')),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  UNIQUE (dept, code)
);

-- Mỗi dòng là một phát sinh. Máy trưng bày/test có thể nằm ngoài dự án: khi đó dùng place.
CREATE TABLE journal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dept TEXT NOT NULL CHECK (dept IN ('pkd1', 'pkd2')),
  date TEXT NOT NULL,                       -- yyyy-mm-dd
  project_id INTEGER REFERENCES projects (id),
  place TEXT NOT NULL DEFAULT '',
  type_id INTEGER NOT NULL REFERENCES machine_types (id),
  action TEXT NOT NULL CHECK (action IN (
    'Tồn đầu kỳ hợp đồng', 'Lắp hợp đồng', 'Thu hợp đồng', 'Đổi đi hợp đồng', 'Đổi về hợp đồng',
    'Lắp trưng bày', 'Thu trưng bày', 'Lắp test', 'Thu test')),
  qty INTEGER NOT NULL CHECK (qty > 0),
  serial TEXT NOT NULL DEFAULT '',
  person TEXT NOT NULL DEFAULT '',
  ref TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  swap_id TEXT,                             -- các dòng của cùng một lần đổi máy
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (project_id IS NOT NULL OR place <> '')
);
CREATE INDEX journal_dept_date ON journal (dept, date);
CREATE INDEX journal_project ON journal (project_id);
CREATE INDEX journal_type ON journal (type_id);

CREATE TABLE visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dept TEXT NOT NULL CHECK (dept IN ('pkd1', 'pkd2')),
  date TEXT NOT NULL,
  project_id INTEGER NOT NULL REFERENCES projects (id),
  technician TEXT NOT NULL DEFAULT '',
  ref TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX visits_project ON visits (project_id, date);
CREATE INDEX visits_dept_date ON visits (dept, date);

CREATE TABLE visit_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visit_id INTEGER NOT NULL REFERENCES visits (id) ON DELETE CASCADE,
  type_id INTEGER NOT NULL REFERENCES machine_types (id),
  counted INTEGER NOT NULL CHECK (counted >= 0)
);
CREATE INDEX visit_lines_visit ON visit_lines (visit_id);

CREATE TABLE login_failures (
  ip TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX login_failures_ip ON login_failures (ip, at);
