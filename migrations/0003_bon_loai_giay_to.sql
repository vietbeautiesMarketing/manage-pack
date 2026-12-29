-- Mỗi lần lắp, thu, đổi có 4 loại giấy tờ: phiếu, biên bản, phụ lục, hợp đồng. Mỗi loại một dòng, chỉ lưu loại có ghi gì.
-- slip_group giống cột cùng tên trong journal: các dòng ghi cùng lúc dùng chung một bộ giấy tờ.
CREATE TABLE papers (
  slip_group TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('Phiếu', 'Biên bản', 'Phụ lục', 'Hợp đồng')),
  state TEXT NOT NULL DEFAULT '' CHECK (state IN ('', 'Chưa có', 'Đã nhận')),
  date TEXT NOT NULL DEFAULT '',            -- ngày nhận, chỉ có khi đã nhận
  note TEXT NOT NULL DEFAULT '',            -- số giấy tờ hoặc ghi chú
  PRIMARY KEY (slip_group, kind)
);

-- Chuyển phần phiếu và biên bản đã ghi. Các cột ref, slip, slip_note, slip_date trong journal từ đây không dùng nữa.
UPDATE journal SET slip_group = 'cu-' || id WHERE slip_group IS NULL;
INSERT INTO papers (slip_group, kind, state, date, note)
  SELECT slip_group, 'Phiếu', CASE slip WHEN 'Chưa có phiếu' THEN 'Chưa có' WHEN 'Đã nhận phiếu' THEN 'Đã nhận' ELSE '' END, slip_date, slip_note
  FROM journal WHERE slip <> '' OR slip_note <> '' GROUP BY slip_group;
INSERT INTO papers (slip_group, kind, note) SELECT slip_group, 'Biên bản', ref FROM journal WHERE ref <> '' GROUP BY slip_group;
