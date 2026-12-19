-- 0003_homework_period.sql
-- 기간 숙제: start_date ~ due_date 사이에 한 번만 하면 되는 숙제. NULL이면 하루 숙제(due_date = 숙제할 날).
-- 칸만 추가하므로 기존 숙제·별·교환 데이터는 바뀌지 않는다. 여러 번 실행해도 안전하다.
BEGIN;

ALTER TABLE homeworks ADD COLUMN IF NOT EXISTS start_date DATE;
ALTER TABLE homeworks DROP CONSTRAINT IF EXISTS ck_homeworks_period;
ALTER TABLE homeworks ADD CONSTRAINT ck_homeworks_period
  CHECK (start_date IS NULL OR (start_date < due_date AND series_id IS NULL));

COMMIT;
