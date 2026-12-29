-- STT của hợp đồng, theo sổ của từng phòng. Các điểm cùng một hợp đồng dùng chung một số nên không đặt UNIQUE.
ALTER TABLE projects ADD COLUMN stt INTEGER;
