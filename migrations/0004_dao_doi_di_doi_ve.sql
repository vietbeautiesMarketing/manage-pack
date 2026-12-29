-- Đảo tên theo cách phòng kinh doanh gọi: "đổi đi" là máy mới công ty giao cho khách, "đổi về" là máy cũ thu về công ty.
-- Các dòng đã ghi theo nghĩa cũ được đổi tên, máy nào vào máy nào ra vẫn y như lúc nhập.
UPDATE journal SET action = CASE action WHEN 'Đổi đi hợp đồng' THEN 'Đổi về hợp đồng' ELSE 'Đổi đi hợp đồng' END
  WHERE action IN ('Đổi đi hợp đồng', 'Đổi về hợp đồng');
