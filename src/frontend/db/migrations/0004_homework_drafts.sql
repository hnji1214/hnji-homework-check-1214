-- 0004_homework_drafts.sql
-- 숙제 자동 등록: 글·사진·음성에서 찾은 숙제를 승인 전까지 담아 두는 대기함 + 출처별 위임 범위.
-- 아이 화면은 homeworks 만 읽으므로, 승인되어 homeworks 로 옮겨지기 전에는 아이에게 보이지 않는다.
-- 새 테이블과 제한 종류만 추가한다. 기존 숙제·별·교환 데이터는 바뀌지 않으며 여러 번 실행해도 안전하다.
BEGIN;

CREATE TABLE IF NOT EXISTS homework_drafts (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id              UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  child_id               UUID NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  intake_id              UUID NOT NULL,               -- 같은 글·사진·말에서 함께 나온 묶음
  source                 VARCHAR(10) NOT NULL CHECK (source IN ('TEXT','PHOTO','VOICE')),
  subject_id             UUID NOT NULL REFERENCES subjects(id),
  title                  VARCHAR(30) NOT NULL,
  amount                 VARCHAR(30),
  start_date             DATE,
  due_date               DATE NOT NULL,
  points                 SMALLINT NOT NULL DEFAULT 1 CHECK (points BETWEEN 1 AND 5),
  date_guessed           BOOLEAN NOT NULL DEFAULT false, -- 원문에 날짜가 없어 오늘로 채움
  quote                  VARCHAR(120),                -- 근거가 된 원문 일부
  status                 VARCHAR(10) NOT NULL DEFAULT 'PENDING'
                         CHECK (status IN ('PENDING','APPROVED','REJECTED')),
  auto_approved          BOOLEAN NOT NULL DEFAULT false, -- 위임 설정(자동 등록)으로 등록됨
  edited                 BOOLEAN NOT NULL DEFAULT false, -- 고쳐서 승인함
  homework_id            UUID REFERENCES homeworks(id),
  created_by_guardian_id UUID REFERENCES guardians(id) ON DELETE SET NULL,
  decided_by_guardian_id UUID REFERENCES guardians(id) ON DELETE SET NULL,
  decided_at             TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_drafts_period CHECK (start_date IS NULL OR start_date < due_date),
  CONSTRAINT ck_drafts_decided CHECK ((status = 'PENDING') = (decided_at IS NULL)),
  CONSTRAINT ck_drafts_homework CHECK ((status = 'APPROVED') = (homework_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_drafts_family_created ON homework_drafts (family_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_drafts_pending ON homework_drafts (family_id) WHERE status = 'PENDING';

-- 행이 없으면 ASK(승인 필요)
CREATE TABLE IF NOT EXISTS intake_settings (
  family_id  UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  source     VARCHAR(10) NOT NULL CHECK (source IN ('TEXT','PHOTO','VOICE')),
  mode       VARCHAR(5) NOT NULL DEFAULT 'ASK' CHECK (mode IN ('AUTO','ASK','OFF')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (family_id, source)
);

ALTER TABLE homework_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE intake_settings ENABLE ROW LEVEL SECURITY;

ALTER TABLE rate_limits DROP CONSTRAINT IF EXISTS rate_limits_scope_check;
ALTER TABLE rate_limits ADD CONSTRAINT rate_limits_scope_check
  CHECK (scope IN ('LOGIN','SIGNUP','PASSWORD_RESET','INVITE_LOOKUP','INTAKE'));

COMMIT;
