-- Phiếu của từng lần lắp, thu, đổi: đã có chưa, ghi chú, ngày nhận.
-- slip_group: các dòng ghi cùng lúc dùng chung một phiếu. Đổi máy có hai phiếu, đổi đi và đổi về.
ALTER TABLE journal ADD COLUMN slip TEXT NOT NULL DEFAULT '' CHECK (slip IN ('', 'Chưa có phiếu', 'Đã nhận phiếu'));
ALTER TABLE journal ADD COLUMN slip_note TEXT NOT NULL DEFAULT '';
ALTER TABLE journal ADD COLUMN slip_date TEXT NOT NULL DEFAULT '';
ALTER TABLE journal ADD COLUMN slip_group TEXT;
CREATE INDEX journal_slip_group ON journal (slip_group);

-- Bảo trì: ngoài số máy đếm được (counted) còn ghi số máy đã làm (done). Mỗi số đều có thể để trống.
CREATE TABLE visit_lines_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visit_id INTEGER NOT NULL REFERENCES visits (id) ON DELETE CASCADE,
  type_id INTEGER NOT NULL REFERENCES machine_types (id),
  counted INTEGER CHECK (counted >= 0),
  done INTEGER CHECK (done >= 0),
  CHECK (counted IS NOT NULL OR done IS NOT NULL)
);
INSERT INTO visit_lines_new (id, visit_id, type_id, counted) SELECT id, visit_id, type_id, counted FROM visit_lines;
DROP TABLE visit_lines;
ALTER TABLE visit_lines_new RENAME TO visit_lines;
CREATE INDEX visit_lines_visit ON visit_lines (visit_id);

-- Danh sách nhân viên để chọn, dùng chung cho cả hai phòng. Một người có thể giữ cả hai vai trò.
CREATE TABLE staff (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  technician INTEGER NOT NULL DEFAULT 0 CHECK (technician IN (0, 1)),
  manager INTEGER NOT NULL DEFAULT 0 CHECK (manager IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Lấy sẵn những tên đã ghi trong sổ.
INSERT INTO staff (name, manager) SELECT DISTINCT TRIM(manager), 1 FROM projects WHERE TRIM(manager) <> '';
INSERT INTO staff (name, technician) SELECT DISTINCT TRIM(technician), 1 FROM visits WHERE TRIM(technician) <> ''
  ON CONFLICT (name) DO UPDATE SET technician = 1;
