-- 0001_init.sql
-- 우리집 숙제 체크 - 초기 스키마 (근거: 03.구현문서/데이터베이스설계서.md v1.0)
-- 19개 테이블, 인덱스, 불변 트리거, updated_at 트리거, RLS(정책 없음 = 전체 거부)

BEGIN;

-- ---------------------------------------------------------------
-- 공통 함수
-- ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE'
     AND current_setting('app.purge_family', true) = 'on' THEN
    RETURN OLD;                       -- 가족 삭제(퍼지) 트랜잭션에서만 허용
  END IF;
  RAISE EXCEPTION '% on % is not allowed (append-only)', TG_OP, TG_TABLE_NAME;
END; $$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------
-- 가족·계정
-- ---------------------------------------------------------------
CREATE TABLE families (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       VARCHAR(20) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE guardians (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id       UUID REFERENCES families(id) ON DELETE SET NULL,
  email           VARCHAR(100) NOT NULL,
  password_hash   VARCHAR(255) NOT NULL,
  display_name    VARCHAR(10) NOT NULL,
  is_owner        BOOLEAN NOT NULL DEFAULT false,
  session_version INTEGER NOT NULL DEFAULT 1,
  joined_at       TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_guardians_owner_family CHECK (is_owner = false OR family_id IS NOT NULL)
);
CREATE UNIQUE INDEX uq_guardians_email ON guardians (lower(email));
CREATE UNIQUE INDEX uq_guardians_one_owner ON guardians (family_id) WHERE is_owner;
CREATE INDEX idx_guardians_family ON guardians (family_id);

CREATE TABLE children (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id        UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  name             VARCHAR(10) NOT NULL,
  avatar           VARCHAR(20) NOT NULL,
  pin_hash         VARCHAR(255) NOT NULL,
  pin_failed_count SMALLINT NOT NULL DEFAULT 0,
  pin_locked_until TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_children_pin_failed CHECK (pin_failed_count BETWEEN 0 AND 5)
);
CREATE INDEX idx_children_family ON children (family_id);

CREATE TABLE child_devices (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id             UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  label                 VARCHAR(20) NOT NULL,
  token_hash            CHAR(64) NOT NULL UNIQUE,
  linked_by_guardian_id UUID REFERENCES guardians(id) ON DELETE SET NULL,
  linked_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at          TIMESTAMPTZ,
  expires_at            TIMESTAMPTZ NOT NULL,
  revoked_at            TIMESTAMPTZ
);
CREATE INDEX idx_devices_family_active ON child_devices (family_id) WHERE revoked_at IS NULL;

CREATE TABLE invites (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id              UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  code                   VARCHAR(43) NOT NULL UNIQUE,
  invitee_label          VARCHAR(10),
  created_by_guardian_id UUID REFERENCES guardians(id) ON DELETE SET NULL,
  expires_at             TIMESTAMPTZ NOT NULL,
  used_at                TIMESTAMPTZ,
  used_by_guardian_id    UUID REFERENCES guardians(id) ON DELETE SET NULL,
  revoked_at             TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_invites_family_pending ON invites (family_id)
  WHERE used_at IS NULL AND revoked_at IS NULL;

CREATE TABLE password_reset_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  guardian_id UUID NOT NULL REFERENCES guardians(id) ON DELETE CASCADE,
  token_hash  CHAR(64) NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_reset_guardian ON password_reset_tokens (guardian_id);

CREATE TABLE rate_limits (
  scope        VARCHAR(20) NOT NULL
               CHECK (scope IN ('LOGIN','SIGNUP','PASSWORD_RESET','INVITE_LOOKUP')),
  key_hash     CHAR(64) NOT NULL,
  bucket_start TIMESTAMPTZ NOT NULL,
  hit_count    INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (scope, key_hash, bucket_start)
);
CREATE INDEX idx_rate_bucket ON rate_limits (bucket_start);

-- ---------------------------------------------------------------
-- 숙제
-- ---------------------------------------------------------------
CREATE TABLE subjects (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id  UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  name       VARCHAR(10) NOT NULL,
  icon       VARCHAR(30) NOT NULL,
  color      VARCHAR(10) NOT NULL
             CHECK (color IN ('korean','math','english','science','social','reading','academy','etc')),
  hidden     BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_subjects_family_name ON subjects (family_id, name);
CREATE INDEX idx_subjects_family_order ON subjects (family_id, sort_order);

CREATE TABLE homework_series (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id              UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  child_id               UUID NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  subject_id             UUID NOT NULL REFERENCES subjects(id),
  title                  VARCHAR(30) NOT NULL,
  amount                 VARCHAR(30),
  points                 SMALLINT NOT NULL DEFAULT 1,
  weekdays               SMALLINT[] NOT NULL,
  start_date             DATE NOT NULL,
  end_date               DATE NOT NULL,
  created_by_guardian_id UUID REFERENCES guardians(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_series_weekdays CHECK (
    cardinality(weekdays) BETWEEN 1 AND 7
    AND weekdays <@ ARRAY[1,2,3,4,5,6,7]::smallint[]),
  CONSTRAINT ck_series_period CHECK (end_date >= start_date AND end_date <= start_date + 92),
  CONSTRAINT ck_series_points CHECK (points BETWEEN 1 AND 5)
);
CREATE INDEX idx_series_family ON homework_series (family_id, child_id);

CREATE TABLE homeworks (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id              UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  child_id               UUID NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  subject_id             UUID NOT NULL REFERENCES subjects(id),
  series_id              UUID REFERENCES homework_series(id) ON DELETE SET NULL,
  is_series_exception    BOOLEAN NOT NULL DEFAULT false,
  title                  VARCHAR(30) NOT NULL,
  amount                 VARCHAR(30),
  due_date               DATE NOT NULL,
  points                 SMALLINT NOT NULL DEFAULT 1,
  status                 VARCHAR(10) NOT NULL DEFAULT 'TODO'
                         CHECK (status IN ('TODO','DONE','EXCLUDED')),
  exclude_reason         VARCHAR(20),
  checked_by_child_id    UUID REFERENCES children(id) ON DELETE SET NULL,
  checked_by_guardian_id UUID REFERENCES guardians(id) ON DELETE SET NULL,
  checked_at             TIMESTAMPTZ,
  sort_order             INTEGER NOT NULL DEFAULT 0,
  ledger_seq             INTEGER NOT NULL DEFAULT 0,
  proof_memo             VARCHAR(50),
  proof_photo_path       VARCHAR(255),
  created_by_guardian_id UUID REFERENCES guardians(id) ON DELETE SET NULL,
  deleted_at             TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_homeworks_points CHECK (points BETWEEN 1 AND 5),
  CONSTRAINT ck_homeworks_checked_by
    CHECK (num_nonnulls(checked_by_child_id, checked_by_guardian_id) <= 1)
);
-- Q-6: 체크한 계정 삭제로 FK가 NULL이 된 과거 행을 허용하기 위해 NOT VALID
ALTER TABLE homeworks ADD CONSTRAINT ck_homeworks_done CHECK (
  status <> 'DONE'
  OR (checked_at IS NOT NULL
      AND num_nonnulls(checked_by_child_id, checked_by_guardian_id) = 1)
) NOT VALID;
CREATE INDEX idx_homeworks_child_due ON homeworks (family_id, child_id, due_date)
  WHERE deleted_at IS NULL;
CREATE INDEX idx_homeworks_series_due ON homeworks (series_id, due_date)
  WHERE deleted_at IS NULL;
CREATE INDEX idx_homeworks_subject ON homeworks (subject_id);

-- ---------------------------------------------------------------
-- 보너스 규칙 / 기간 (point_ledger가 bonus_periods를 참조하므로 먼저 생성)
-- ---------------------------------------------------------------
CREATE TABLE bonus_rules (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id              UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  enabled                BOOLEAN NOT NULL DEFAULT false,
  period_type            VARCHAR(10) NOT NULL DEFAULT 'WEEKLY'
                         CHECK (period_type IN ('WEEKLY','MONTHLY','CUSTOM')),
  custom_start           DATE,
  custom_end             DATE,
  criteria_type          VARCHAR(10) NOT NULL DEFAULT 'RATE'
                         CHECK (criteria_type IN ('RATE','COUNT')),
  criteria_value         INTEGER NOT NULL DEFAULT 80,
  bonus_points           INTEGER NOT NULL DEFAULT 10 CHECK (bonus_points BETWEEN 1 AND 100),
  effective_from         DATE NOT NULL,
  created_by_guardian_id UUID REFERENCES guardians(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_bonus_rules_effective UNIQUE (family_id, effective_from),
  CONSTRAINT ck_rule_criteria CHECK (
    (criteria_type = 'RATE'  AND criteria_value BETWEEN 50 AND 100)
    OR (criteria_type = 'COUNT' AND criteria_value BETWEEN 1 AND 200)),
  CONSTRAINT ck_rule_custom CHECK (
    period_type <> 'CUSTOM'
    OR (custom_start IS NOT NULL AND custom_end IS NOT NULL AND custom_end >= custom_start))
);
CREATE INDEX idx_rules_family_effective ON bonus_rules (family_id, effective_from DESC);

CREATE TABLE bonus_periods (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id             UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  child_id              UUID NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  period_start          DATE NOT NULL,
  period_end            DATE NOT NULL,
  result                VARCHAR(15) NOT NULL DEFAULT 'PENDING'
                        CHECK (result IN ('PENDING','ACHIEVED','NOT_ACHIEVED','NO_HOMEWORK')),
  rule_id               UUID REFERENCES bonus_rules(id),
  criteria_type         VARCHAR(10),
  criteria_value        INTEGER,
  bonus_points          INTEGER,
  total_count           INTEGER,
  done_count            INTEGER,
  excluded_count        INTEGER,
  rate                  NUMERIC(4,1),
  paid_points           INTEGER NOT NULL DEFAULT 0,
  judged_at             TIMESTAMPTZ,
  judged_by_guardian_id UUID REFERENCES guardians(id) ON DELETE SET NULL,
  overridden            BOOLEAN NOT NULL DEFAULT false,
  ledger_seq            INTEGER NOT NULL DEFAULT 0,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_bonus_periods_child_start UNIQUE (child_id, period_start),
  CONSTRAINT ck_period_range CHECK (period_end >= period_start),
  CONSTRAINT ck_period_pending CHECK ((result = 'PENDING') = (judged_at IS NULL))
);
CREATE INDEX idx_periods_pending ON bonus_periods (child_id, period_end) WHERE result = 'PENDING';
CREATE INDEX idx_periods_child_start ON bonus_periods (child_id, period_start DESC);

-- ---------------------------------------------------------------
-- 상점 / 교환
-- ---------------------------------------------------------------
CREATE TABLE rewards (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id   UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  name        VARCHAR(20) NOT NULL,
  cost        INTEGER NOT NULL CHECK (cost BETWEEN 1 AND 1000),
  emoji       VARCHAR(30),
  image_path  VARCHAR(255),
  description VARCHAR(50),
  sold_out    BOOLEAN NOT NULL DEFAULT false,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  deleted_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_rewards_visual CHECK (emoji IS NOT NULL OR image_path IS NOT NULL)
);
CREATE INDEX idx_rewards_family_order ON rewards (family_id, sort_order) WHERE deleted_at IS NULL;

CREATE TABLE exchanges (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id                UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  child_id                 UUID NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  reward_id                UUID NOT NULL REFERENCES rewards(id),
  reward_name              VARCHAR(20) NOT NULL,
  reward_emoji             VARCHAR(30),
  reward_image_path        VARCHAR(255),
  cost                     INTEGER NOT NULL CHECK (cost > 0),
  status                   VARCHAR(20) NOT NULL DEFAULT 'REQUESTED'
                           CHECK (status IN ('REQUESTED','APPROVED','DELIVERED','REJECTED',
                                             'CANCELED_BY_CHILD','CANCELED_REFUNDED')),
  requested_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_at              TIMESTAMPTZ,
  delivered_at             TIMESTAMPTZ,
  processed_by_guardian_id UUID REFERENCES guardians(id) ON DELETE SET NULL,
  processed_at             TIMESTAMPTZ,
  message_to_child         VARCHAR(50),
  cancel_reason            VARCHAR(30),
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_exchange_dates CHECK (
    status NOT IN ('APPROVED','DELIVERED','CANCELED_REFUNDED') OR approved_at IS NOT NULL)
);
CREATE INDEX idx_exchanges_family_status ON exchanges (family_id, status, requested_at DESC);
CREATE INDEX idx_exchanges_child_requested ON exchanges (child_id, requested_at DESC);
CREATE INDEX idx_exchanges_reward_pending ON exchanges (reward_id) WHERE status = 'REQUESTED';

-- ---------------------------------------------------------------
-- 포인트
-- ---------------------------------------------------------------
CREATE TABLE point_accounts (
  child_id   UUID PRIMARY KEY REFERENCES children(id) ON DELETE CASCADE,
  family_id  UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  balance    INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
  debt       INTEGER NOT NULL DEFAULT 0 CHECK (debt >= 0),
  reserved   INTEGER NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_points_exclusive CHECK (balance = 0 OR debt = 0)
);

CREATE TABLE point_ledger (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id          UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  child_id           UUID NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  type               VARCHAR(20) NOT NULL CHECK (type IN (
                       'HW_EARN','HW_REVOKE','BONUS','BONUS_REVOKE',
                       'EXCHANGE','EXCHANGE_REFUND','ADJUST_PLUS','ADJUST_MINUS')),
  requested          INTEGER NOT NULL CHECK (requested > 0),
  applied_to_balance INTEGER NOT NULL,
  applied_to_debt    INTEGER NOT NULL,
  balance_after      INTEGER NOT NULL CHECK (balance_after >= 0),
  debt_after         INTEGER NOT NULL CHECK (debt_after >= 0),
  reason             VARCHAR(60),
  homework_id        UUID REFERENCES homeworks(id),
  exchange_id        UUID REFERENCES exchanges(id),
  bonus_period_id    UUID REFERENCES bonus_periods(id),
  show_to_child      BOOLEAN NOT NULL DEFAULT true,
  idempotency_key    VARCHAR(100) NOT NULL UNIQUE,
  actor_type         VARCHAR(10) NOT NULL CHECK (actor_type IN ('CHILD','GUARDIAN','SYSTEM')),
  actor_child_id     UUID REFERENCES children(id) ON DELETE SET NULL,
  actor_guardian_id  UUID REFERENCES guardians(id) ON DELETE SET NULL,
  actor_name         VARCHAR(10),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_ledger_sign_plus CHECK (
    type NOT IN ('HW_EARN','BONUS','EXCHANGE_REFUND','ADJUST_PLUS')
    OR (applied_to_balance >= 0 AND applied_to_debt <= 0
        AND applied_to_balance - applied_to_debt = requested)),
  CONSTRAINT ck_ledger_sign_minus CHECK (
    type IN ('HW_EARN','BONUS','EXCHANGE_REFUND','ADJUST_PLUS')
    OR (applied_to_balance <= 0 AND applied_to_debt >= 0
        AND applied_to_debt - applied_to_balance = requested)),
  CONSTRAINT ck_ledger_minus_exchange CHECK (type <> 'EXCHANGE' OR applied_to_debt = 0),
  CONSTRAINT ck_ledger_one_ref CHECK (num_nonnulls(homework_id, exchange_id, bonus_period_id) <= 1),
  CONSTRAINT ck_ledger_ref_by_type CHECK (
    (type NOT IN ('HW_EARN','HW_REVOKE')            OR homework_id     IS NOT NULL)
    AND (type NOT IN ('BONUS','BONUS_REVOKE')       OR bonus_period_id IS NOT NULL)
    AND (type NOT IN ('EXCHANGE','EXCHANGE_REFUND') OR exchange_id     IS NOT NULL))
);
CREATE INDEX idx_ledger_child_created ON point_ledger (child_id, created_at DESC, id DESC);
CREATE INDEX idx_ledger_homework ON point_ledger (homework_id) WHERE homework_id IS NOT NULL;
CREATE INDEX idx_ledger_exchange ON point_ledger (exchange_id) WHERE exchange_id IS NOT NULL;
CREATE INDEX idx_ledger_bonus ON point_ledger (bonus_period_id) WHERE bonus_period_id IS NOT NULL;

CREATE TRIGGER trg_ledger_immutable
  BEFORE UPDATE OR DELETE ON point_ledger
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- ---------------------------------------------------------------
-- 칭찬·알림·이력
-- ---------------------------------------------------------------
CREATE TABLE cheers (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id          UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  child_id           UUID NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  author_guardian_id UUID REFERENCES guardians(id) ON DELETE SET NULL,
  author_name        VARCHAR(10) NOT NULL,
  target_type        VARCHAR(10) NOT NULL CHECK (target_type IN ('HOMEWORK','DAY')),
  homework_id        UUID REFERENCES homeworks(id),
  cheer_date         DATE,
  message            VARCHAR(100) NOT NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_cheers_target CHECK (
    (target_type = 'HOMEWORK' AND homework_id IS NOT NULL AND cheer_date IS NULL)
    OR (target_type = 'DAY' AND cheer_date IS NOT NULL AND homework_id IS NULL))
);
CREATE INDEX idx_cheers_child_created ON cheers (child_id, created_at DESC);
CREATE INDEX idx_cheers_homework ON cheers (homework_id) WHERE homework_id IS NOT NULL;

CREATE TABLE notifications (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id      UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  recipient_type VARCHAR(10) NOT NULL CHECK (recipient_type IN ('CHILD','GUARDIAN')),
  child_id       UUID REFERENCES children(id) ON DELETE CASCADE,
  guardian_id    UUID REFERENCES guardians(id) ON DELETE CASCADE,
  type           VARCHAR(40) NOT NULL,
  text           VARCHAR(200) NOT NULL,
  link           VARCHAR(100),
  dedupe_key     VARCHAR(100) NOT NULL,
  read_at        TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_notif_recipient CHECK (
    (recipient_type = 'CHILD'    AND child_id IS NOT NULL    AND guardian_id IS NULL)
    OR (recipient_type = 'GUARDIAN' AND guardian_id IS NOT NULL AND child_id IS NULL))
);
CREATE INDEX idx_notif_child_unread ON notifications (child_id, created_at DESC);
CREATE INDEX idx_notif_guardian_unread ON notifications (guardian_id, created_at DESC);
CREATE UNIQUE INDEX uq_notif_child_dedupe ON notifications (child_id, dedupe_key)
  WHERE child_id IS NOT NULL;
CREATE UNIQUE INDEX uq_notif_guardian_dedupe ON notifications (guardian_id, dedupe_key)
  WHERE guardian_id IS NOT NULL;

CREATE TABLE change_logs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id         UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  type              VARCHAR(10) NOT NULL
                    CHECK (type IN ('HOMEWORK','CHECK','POINT','REWARD','EXCHANGE','BONUS','FAMILY')),
  target_id         UUID,
  summary           VARCHAR(100) NOT NULL,
  before_data       JSONB,
  after_data        JSONB,
  actor_type        VARCHAR(10) NOT NULL CHECK (actor_type IN ('GUARDIAN','CHILD','SYSTEM')),
  actor_guardian_id UUID REFERENCES guardians(id) ON DELETE SET NULL,
  actor_child_id    UUID REFERENCES children(id) ON DELETE SET NULL,
  actor_name        VARCHAR(10) NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_logs_family_created ON change_logs (family_id, created_at DESC, id DESC);
CREATE INDEX idx_logs_target ON change_logs (family_id, target_id, created_at DESC);

CREATE TRIGGER trg_logs_immutable
  BEFORE UPDATE OR DELETE ON change_logs
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- ---------------------------------------------------------------
-- updated_at 자동 갱신 트리거
-- ---------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['families','guardians','children','subjects','homework_series',
    'homeworks','point_accounts','bonus_periods','rewards','exchanges','cheers']
  LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_%1$s_updated_at BEFORE UPDATE ON %1$I
         FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t);
  END LOOP;
END $$;

-- ---------------------------------------------------------------
-- RLS: 모든 테이블 활성화, 정책 없음(전체 거부). 서버(postgres 역할)는 우회.
-- ---------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['families','guardians','children','child_devices','invites',
    'password_reset_tokens','rate_limits','subjects','homework_series','homeworks',
    'point_accounts','point_ledger','bonus_rules','bonus_periods','rewards','exchanges',
    'cheers','notifications','change_logs']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

COMMIT;
