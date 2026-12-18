-- 0002_child_moods.sql
-- 아이의 오늘 기분 (하루 1건, 다시 고르면 덮어씀). 보호자 홈에 보여 준다.
BEGIN;

CREATE TABLE child_moods (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  child_id   UUID NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  mood_date  DATE NOT NULL,
  mood       VARCHAR(20) NOT NULL,
  memo       VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_child_moods_day UNIQUE (child_id, mood_date)
);
CREATE INDEX idx_child_moods_family_date ON child_moods (family_id, mood_date DESC);

CREATE TRIGGER trg_child_moods_updated_at BEFORE UPDATE ON child_moods
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE child_moods ENABLE ROW LEVEL SECURITY;

COMMIT;
