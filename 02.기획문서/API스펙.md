# API 스펙

**프로젝트명**: 우리집 숙제 체크 (가칭)
**작성일**: 2026-12-15
**버전**: v1.0
**근거 문서**: 02.기획문서/기능명세서.md (F-001~048, 공통 규칙 C-1~C-9), 02.기획문서/정보구조도.md (화면·URL·라우팅), 02.기획문서/요구사항정의서.md (NFR)

---

## API 공통 사항

| 항목 | 내용 |
|------|------|
| Base URL | 로컬 `http://localhost:3000/api` / 운영 `https://{vercel-domain}/api` |
| 구현 위치 | `src/frontend/app/api/**/route.ts` (Next.js Route Handlers, M1~M4 통합 배포) |
| 인증 방식 | JWT를 **HttpOnly·Secure·SameSite=Lax 쿠키**로 전달 (같은 도메인 구조라 Bearer 헤더 대신 쿠키 사용, XSS로 토큰 탈취 방지) |
| 응답 형식 | JSON (`Content-Type: application/json; charset=utf-8`) |
| 문자 인코딩 | UTF-8 |
| 날짜·시간 | 날짜는 `YYYY-MM-DD`(한국 시간 기준 날짜), 일시는 ISO 8601 `+09:00` (예: `2027-01-11T20:10:00+09:00`). 주는 월요일 시작 (C-1) |
| ID 형식 | UUID v4 문자열 |
| 목록 페이지 | 커서 방식: `?cursor=&limit=` (limit 기본 20, 최대 50). 응답 `nextCursor`가 null이면 마지막 |
| 변경 요청 보호 | POST/PUT/PATCH/DELETE는 `Origin` 헤더가 자기 도메인일 때만 허용 (CSRF 방지) |
| 요청 본문 | 최대 1MB (사진 업로드 API 제외). 특수문자(`!` 등) 포함 본문이 깨지지 않도록 공통 파서 사용 (Vercel 바디 이스케이프 이슈 대응) |

### 인증 토큰 3종

| 토큰 | 쿠키 이름 | 유효기간 | 발급 API | 담긴 정보 |
|------|-----------|----------|----------|-----------|
| 보호자 세션 | `hw_parent` | 30일 | API-001, 002, 023 | guardianId, familyId, isOwner |
| 아이 기기 토큰 | `hw_device` | 90일 | API-013 | deviceId, familyId |
| 아이 세션 | `hw_kid` | 7일 | API-007 | childId, familyId, deviceId |

> 서명 키: 환경변수 `JWT_SECRET`. 기기 토큰은 DB에 해시를 저장해 해제(API-014) 시 즉시 무효화한다. 보호자 세션은 비밀번호 변경·가족에서 내보내기 시 무효화한다(세션 버전 값 비교).

### 권한 표기

| 표기 | 의미 |
|------|------|
| 공개 | 로그인 없이 호출 |
| 보호자 | 보호자 세션 필요 (소유자 포함) |
| 소유자 | 보호자 세션 + isOwner=true |
| 아이 | 아이 세션 필요 |
| 기기 | 아이 기기 토큰 필요 |

모든 인증 API는 요청 리소스의 familyId가 세션의 familyId와 다르면 **404**로 응답한다(존재 여부 숨김, C-3).

### 응답 형식

**성공**

```json
{
  "status": "success",
  "data": {}
}
```

**실패**

```json
{
  "status": "error",
  "error": {
    "code": "NOT_ENOUGH_POINTS",
    "message": "쓸 수 있는 포인트가 부족합니다.",
    "kidMessage": "별 5개 더 모으면 돼!",
    "fields": { "title": "제목을 입력해 주세요." }
  }
}
```

| 필드 | 설명 |
|------|------|
| code | 에러 코드 (아래 표) |
| message | 보호자 화면용 문구 (존댓말) |
| kidMessage | 아이 API에서만 제공. 아이 화면에 그대로 표시할 문구 (F-042 규칙) |
| fields | 입력 검증 오류일 때 필드별 메시지 |

### 공통 동작 (모든 인증 API)

| # | 동작 | 근거 |
|---|------|------|
| 1 | 요청 처리 전, 해당 가족에 "종료됐지만 판정 안 된 보너스 기간"이 있으면 먼저 판정한다 (실패해도 본 요청은 계속 처리, 다음 요청에서 재시도) | F-030 |
| 2 | 포인트를 바꾸는 API는 원장 엔진(F-025)을 한 트랜잭션에서 호출하고, 응답에 처리 후 `points` 요약을 포함한다 | C-5, C-6 |
| 3 | 보호자의 변경 API는 변경 이력(F-011)을 남긴다 | C-4 |
| 4 | 체크·교환 처리·판정은 같은 요청을 반복해도 한 번만 반영된다. 상태 기반 API는 이미 목표 상태면 200과 현재 상태를 돌려준다 | C-7 |

## 공통 에러 코드

| HTTP 상태 코드 | 에러 코드 | 설명 |
|----------------|-----------|------|
| 400 | BAD_REQUEST | 잘못된 요청 (JSON 형식 오류 등) |
| 400 | VALIDATION_ERROR | 입력값 검증 실패. `fields`에 상세 |
| 401 | UNAUTHORIZED | 세션 없음·만료. 보호자는 /login, 아이는 /kid/login으로 이동 |
| 401 | INVALID_CREDENTIALS | 이메일 또는 비밀번호 불일치 (어느 쪽인지 구분하지 않음) |
| 401 | DEVICE_NOT_LINKED | 아이 기기 토큰 없음·만료·해제됨 |
| 403 | FORBIDDEN | 역할 권한 없음 (예: 아이 세션으로 보호자 API 호출) |
| 403 | OWNER_ONLY | 소유자 전용 기능 |
| 403 | PAST_DUE | 마감 지난 숙제를 아이가 변경하려 함 |
| 403 | ORIGIN_MISMATCH | 다른 출처의 변경 요청 |
| 404 | NOT_FOUND | 리소스 없음 또는 다른 가족의 리소스 |
| 409 | CONFLICT | 일반 충돌 (중복 등) |
| 409 | EMAIL_EXISTS | 이미 가입된 이메일 |
| 409 | ALREADY_IN_FAMILY | 다른 가족에 이미 속한 계정 |
| 409 | CHILD_LIMIT | 아이 프로필 1개 초과 (MVP) |
| 409 | INVALID_STATE | 현재 상태에서 할 수 없는 동작 (예: 거절된 교환 승인) |
| 409 | ALREADY_PROCESSED | 다른 보호자가 먼저 처리함 |
| 409 | NOT_ENOUGH_POINTS | 쓸 수 있는 포인트 또는 잔액 부족 |
| 409 | REWARD_UNAVAILABLE | 품절·삭제된 상품 |
| 409 | PRICE_CHANGED | 신청 사이 필요 포인트가 바뀜 |
| 409 | LIMIT_EXCEEDED | 개수 제한 초과 (과목 20, 상품 50, 대기 초대 5 등) |
| 409 | HAS_PENDING_EXCHANGE | 신청 대기 중인 교환이 있는 상품 삭제 시도 |
| 410 | INVITE_INVALID | 만료·폐기·사용된 초대 링크 |
| 413 | PAYLOAD_TOO_LARGE | 업로드 용량 초과 |
| 423 | PIN_LOCKED | PIN 5회 실패 잠금 중. `data.lockedUntil` 포함 |
| 429 | RATE_LIMITED | 짧은 시간 과다 요청 (로그인·가입·재설정·초대 조회) |
| 500 | INTERNAL_ERROR | 서버 내부 오류 |

---

## API 엔드포인트 목록

| API-ID | Method | URL | 기능명 | 권한 | 관련 기능 ID |
|--------|--------|-----|--------|------|-------------|
| **인증** | | | | | |
| API-001 | POST | /api/auth/signup | 보호자 가입 + 가족 생성 | 공개 | F-001 |
| API-002 | POST | /api/auth/login | 보호자 로그인 | 공개 | F-002 |
| API-003 | POST | /api/auth/logout | 보호자 로그아웃 | 보호자 | F-002 |
| API-004 | GET | /api/auth/me | 현재 세션 정보 | 보호자·아이 | F-007 |
| API-005 | POST | /api/auth/password-reset | 비밀번호 재설정 메일 요청 (P1) | 공개 | F-003 |
| API-006 | POST | /api/auth/password-reset/confirm | 새 비밀번호 저장 (P1) | 공개(재설정 토큰) | F-003 |
| API-007 | POST | /api/auth/child-login | 아이 PIN 로그인 | 기기 | F-006 |
| API-008 | POST | /api/auth/child-logout | 아이 나가기 | 아이 | F-006 |
| **아이 프로필·기기** | | | | | |
| API-009 | POST | /api/children | 아이 프로필 생성 | 보호자 | F-004 |
| API-010 | PATCH | /api/children/{id} | 아이 프로필 수정 | 보호자 | F-004 |
| API-011 | PUT | /api/children/{id}/pin | PIN 재설정 (잠금 해제) | 보호자 | F-004, F-006 |
| API-012 | GET | /api/devices | 연결 기기 목록 | 보호자 | F-005 |
| API-013 | POST | /api/devices | 이 기기를 아이 기기로 연결 | 보호자 | F-005 |
| API-014 | DELETE | /api/devices/{id} | 기기 연결 해제 | 보호자 | F-005 |
| API-015 | GET | /api/devices/current/profiles | 이 기기의 아이 프로필 목록 | 기기 | F-006 |
| **가족·초대·이력** | | | | | |
| API-016 | GET | /api/family | 가족 정보·보호자 목록 | 보호자 | F-010 |
| API-017 | DELETE | /api/family/members/{id} | 보호자 내보내기 | 소유자 | F-010 |
| API-018 | DELETE | /api/family | 가족 삭제 | 소유자 | F-010 |
| API-019 | GET | /api/invites | 대기 중 초대 목록 | 소유자 | F-008 |
| API-020 | POST | /api/invites | 초대 링크 생성 | 소유자 | F-008 |
| API-021 | DELETE | /api/invites/{id} | 초대 폐기 | 소유자 | F-008 |
| API-022 | GET | /api/invites/{code} | 초대 링크 확인 | 공개 | F-009 |
| API-023 | POST | /api/invites/{code}/accept | 초대 수락 (가입 또는 로그인 포함) | 공개 | F-009 |
| API-024 | GET | /api/history | 변경 이력 | 보호자 | F-011 |
| **과목** | | | | | |
| API-025 | GET | /api/subjects | 과목 목록 | 보호자 | F-012 |
| API-026 | POST | /api/subjects | 과목 추가 | 보호자 | F-012 |
| API-027 | PATCH | /api/subjects/{id} | 과목 수정·숨기기·순서 | 보호자 | F-012 |
| **숙제 (보호자)** | | | | | |
| API-028 | GET | /api/homeworks | 기간별 숙제 목록 (캘린더·체크 확인) | 보호자 | F-015, F-022 |
| API-029 | POST | /api/homeworks | 숙제 등록 | 보호자 | F-013 |
| API-030 | PATCH | /api/homeworks/{id} | 숙제 수정·날짜 옮기기 | 보호자 | F-013, F-018 |
| API-031 | DELETE | /api/homeworks/{id} | 숙제 삭제 | 보호자 | F-013 |
| API-032 | POST | /api/homework-series | 반복 숙제 등록 | 보호자 | F-014 |
| API-033 | PATCH | /api/homework-series/{id} | 반복 숙제 수정 (범위 선택) | 보호자 | F-014 |
| API-034 | DELETE | /api/homework-series/{id} | 반복 숙제 삭제 (범위 선택) | 보호자 | F-014 |
| API-035 | POST | /api/homeworks/copy-week | 주 계획 복사 (미리보기 포함) | 보호자 | F-016 |
| API-036 | POST | /api/homeworks/{id}/exclude | 제외 처리 | 보호자 | F-017 |
| API-037 | DELETE | /api/homeworks/{id}/exclude | 제외 취소 | 보호자 | F-017 |
| API-038 | PUT | /api/homeworks/{id}/check | 보호자 체크 수정 | 보호자 | F-022 |
| API-039 | GET | /api/parent/home | 보호자 홈 요약 | 보호자 | F-022, F-026, F-029, F-034 |
| **아이** | | | | | |
| API-040 | GET | /api/child/today | 오늘의 숙제 (홈 요약 포함) | 아이 | F-019, F-026, F-029, F-040 |
| API-041 | PUT | /api/child/homeworks/{id}/check | 아이 체크·해제 | 아이 | F-020 |
| API-042 | PUT | /api/homeworks/order | 하루 숙제 순서 저장 (P1) | 보호자 | F-024 |
| API-043 | POST | /api/child/homeworks/{id}/proof | 메모·사진 인증 (P1) | 아이 | F-023 |
| **포인트** | | | | | |
| API-044 | GET | /api/points/summary | 포인트 요약 | 보호자·아이 | F-026 |
| API-045 | GET | /api/points/ledger | 포인트 원장 내역 | 보호자 | F-037 |
| API-046 | POST | /api/points/adjust | 보호자 포인트 조정 | 보호자 | F-027 |
| **보너스** | | | | | |
| API-047 | GET | /api/bonus-rule | 보너스 규칙 조회 | 보호자 | F-028 |
| API-048 | PUT | /api/bonus-rule | 보너스 규칙 저장 | 보호자 | F-028 |
| API-049 | GET | /api/bonus/progress | 진행 중 기간 진행률 | 보호자·아이 | F-029 |
| API-050 | GET | /api/bonus/periods | 판정 결과 목록 | 보호자 | F-031, F-037 |
| API-051 | POST | /api/bonus/periods/{id}/rejudge | 재판정 | 보호자 | F-031 |
| API-052 | POST | /api/bonus/periods/{id}/override | 판정 결과 직접 수정 | 보호자 | F-031 |
| API-053 | GET | /api/cron/bonus-judge | 보조 일괄 판정 (선택) | Cron 비밀값 | F-030 |
| **상점·교환** | | | | | |
| API-054 | GET | /api/rewards | 상점 상품 목록 (보호자) | 보호자 | F-032 |
| API-055 | POST | /api/rewards | 상품 등록 | 보호자 | F-032 |
| API-056 | PATCH | /api/rewards/{id} | 상품 수정·품절·순서 | 보호자 | F-032 |
| API-057 | DELETE | /api/rewards/{id} | 상품 삭제 | 보호자 | F-032 |
| API-058 | GET | /api/child/rewards | 상점 구경 (아이) | 아이 | F-033 |
| API-059 | POST | /api/child/exchanges | 교환 신청 | 아이 | F-033 |
| API-060 | POST | /api/child/exchanges/{id}/cancel | 교환 신청 취소 (P1) | 아이 | F-035 |
| API-061 | GET | /api/exchanges | 교환 목록 (보호자) | 보호자 | F-034 |
| API-062 | POST | /api/exchanges/{id}/approve | 승인 (바로 주기 포함) | 보호자 | F-034 |
| API-063 | POST | /api/exchanges/{id}/reject | 거절 | 보호자 | F-034 |
| API-064 | POST | /api/exchanges/{id}/deliver | 지급 완료 | 보호자 | F-034 |
| API-065 | POST | /api/exchanges/{id}/cancel | 교환 취소·포인트 복구 | 보호자 | F-036 |
| **리포트** | | | | | |
| API-066 | GET | /api/reports | 보호자 리포트 | 보호자 | F-037 |
| API-067 | GET | /api/child/records | 아이 내 기록 | 아이 | F-038 |
| API-068 | GET | /api/child/weekly-review | 주간 돌아보기 | 아이 | F-039 |
| **칭찬·알림** | | | | | |
| API-069 | POST | /api/cheers | 칭찬 한마디 작성 | 보호자 | F-040 |
| API-070 | PATCH | /api/cheers/{id} | 칭찬 수정 (작성자) | 보호자 | F-040 |
| API-071 | DELETE | /api/cheers/{id} | 칭찬 삭제 (작성자) | 보호자 | F-040 |
| API-072 | GET | /api/notifications | 알림 목록 (세션 역할에 맞게) | 보호자·아이 | F-041 |
| API-073 | POST | /api/notifications/read | 읽음 처리 | 보호자·아이 | F-041 |
| API-074 | POST | /api/homeworks/{id}/move | 못 한 숙제 다른 날로 옮기기 | 보호자 | F-018 |

> 합계 73개. P1 전용 API: API-005, 006, 042, 043, 060. P2 기능(F-044~048)의 API는 착수 시 추가한다.

---

## 공통 데이터 모델 (응답 객체)

**Homework**

```json
{
  "id": "uuid",
  "subject": { "id": "uuid", "name": "수학", "icon": "calculator", "color": "blue" },
  "title": "수학 익힘",
  "amount": "1~10번",
  "dueDate": "2027-01-11",
  "points": 1,
  "status": "TODO",
  "seriesId": "uuid | null",
  "isSeriesException": false,
  "excludeReason": null,
  "checkedBy": { "type": "CHILD", "id": "uuid", "name": "민지" },
  "checkedAt": "2027-01-11T17:20:00+09:00",
  "sortOrder": 2,
  "proof": { "memo": "다 했어", "photoUrl": "서명 URL(10분) | null" },
  "updatedAt": "2027-01-11T17:20:00+09:00"
}
```

| 필드 | 값 |
|------|----|
| status | `TODO` 미완료 / `DONE` 완료 / `EXCLUDED` 제외 |
| checkedBy.type | `CHILD` / `GUARDIAN` (미완료면 checkedBy null) |

**PointSummary**

```json
{ "balance": 25, "reserved": 20, "available": 5, "debt": 0 }
```

| 필드 | 설명 |
|------|------|
| balance | 잔액 |
| reserved | 사용 예정 (신청 중인 교환 합계) |
| available | 쓸 수 있는 포인트 = max(balance - reserved, 0) |
| debt | 갚을 포인트. **아이 세션 응답에서는 필드를 넣지 않는다** (P-3) |

**LedgerEntry**

```json
{
  "id": "uuid",
  "type": "HW_EARN",
  "requested": 1,
  "appliedToBalance": 1,
  "appliedToDebt": 0,
  "balanceAfter": 26,
  "reason": "수학 익힘 완료",
  "ref": { "kind": "HOMEWORK", "id": "uuid" },
  "actor": { "type": "CHILD", "id": "uuid", "name": "민지" },
  "createdAt": "2027-01-11T17:20:00+09:00"
}
```

| type | 이름 | 부호 |
|------|------|------|
| HW_EARN / HW_REVOKE | 숙제 적립 / 회수 | + / - |
| BONUS / BONUS_REVOKE | 보너스 적립 / 회수 | + / - |
| EXCHANGE / EXCHANGE_REFUND | 교환 차감 / 교환 취소 복구 | - / + |
| ADJUST_PLUS / ADJUST_MINUS | 보호자 조정 | + / - |

**Exchange**

```json
{
  "id": "uuid",
  "reward": { "id": "uuid", "name": "게임 30분", "emoji": "game_controller", "imageUrl": null },
  "cost": 20,
  "status": "REQUESTED",
  "requestedAt": "2027-01-12T19:00:00+09:00",
  "processedBy": null,
  "processedAt": null,
  "messageToChild": null
}
```

| status | 의미 |
|--------|------|
| REQUESTED | 신청 (사용 예정) |
| APPROVED | 승인 (차감 완료) |
| DELIVERED | 지급 완료 |
| REJECTED | 거절 |
| CANCELED_BY_CHILD | 아이 신청 취소 (P1) |
| CANCELED_REFUNDED | 보호자 교환 취소, 포인트 복구 |

**BonusProgress**

```json
{
  "enabled": true,
  "period": { "id": "uuid", "start": "2027-01-11", "end": "2027-01-17" },
  "criteria": { "type": "RATE", "value": 80 },
  "bonusPoints": 10,
  "total": 15, "done": 9, "excluded": 1,
  "rate": 64.3,
  "remainingToGoal": 3,
  "achievable": true
}
```

| 필드 | 설명 |
|------|------|
| criteria.type | `RATE` 완수율(%) / `COUNT` 완료 개수 |
| rate | done / (total - excluded) x 100, 소수 첫째 자리. 분모 0이면 null |
| remainingToGoal | 기준 달성에 더 필요한 완료 수 (올림). 달성 시 0 |
| achievable | 남은 숙제를 다 해도 기준에 못 미치면 false (아이 화면은 응원 문구만, F-029) |

---

## API 상세

### 1. 인증

#### API-001. 보호자 가입 + 가족 생성

| 항목 | 내용 |
|------|------|
| Method | POST |
| URL | `/api/auth/signup` |
| 설명 | 보호자 계정과 가족을 만들고 소유자로 지정한 뒤 보호자 세션 쿠키를 발급한다. 초대 링크 경유 가입은 API-023을 쓴다 |

**Request**

| 파라미터 | 타입 | 필수 | 설명 |
|----------|------|------|------|
| email | string | O | 이메일 형식, 최대 100자 |
| password | string | O | 8~64자, 특수문자 허용. bcryptjs 해시 저장 |
| displayName | string | O | 보호자 표시 이름 1~10자 (예: 엄마) |
| familyName | string | O | 가족 이름 1~20자 |

**Response (201 Created)**

```json
{
  "status": "success",
  "data": {
    "guardian": { "id": "uuid", "displayName": "엄마", "isOwner": true },
    "family": { "id": "uuid", "name": "우리집" },
    "next": "/onboarding"
  }
}
```

처리: 가족 생성 시 기본 과목 8개(국어, 수학, 영어, 과학, 사회, 독서, 학원, 기타)와 보너스 규칙 기본값(매주, 완수율 80%, 10포인트, 사용 안 함 상태)을 함께 만든다. 보너스 규칙은 온보딩에서 켤지 묻는다.

**에러 Response**

| 상태 코드 | 에러 코드 | 조건 |
|-----------|-----------|------|
| 400 | VALIDATION_ERROR | 형식·길이 위반 |
| 409 | EMAIL_EXISTS | 이미 가입된 이메일 |
| 429 | RATE_LIMITED | 같은 IP 10분에 10회 초과 |

#### API-002. 보호자 로그인

| 항목 | 내용 |
|------|------|
| Method | POST |
| URL | `/api/auth/login` |
| 설명 | 이메일·비밀번호 확인 후 보호자 세션 쿠키(30일) 발급 |

**Request**

| 파라미터 | 타입 | 필수 | 설명 |
|----------|------|------|------|
| email | string | O | |
| password | string | O | |

**Response (200 OK)**

```json
{
  "status": "success",
  "data": {
    "guardian": { "id": "uuid", "displayName": "아빠", "isOwner": false },
    "family": { "id": "uuid", "name": "우리집" },
    "next": "/parent"
  }
}
```

`next`: 가족 소속 없음 → `/login?reason=no-family`, 아이 프로필 없음 → `/onboarding`, 그 외 → `/parent`.

**에러 Response**

| 상태 코드 | 에러 코드 | 조건 |
|-----------|-----------|------|
| 401 | INVALID_CREDENTIALS | 이메일 또는 비밀번호 불일치 |
| 429 | RATE_LIMITED | 같은 이메일 10분에 10회 실패 |

#### API-003. 보호자 로그아웃 / API-008. 아이 나가기

| 항목 | API-003 | API-008 |
|------|---------|---------|
| Method / URL | POST `/api/auth/logout` | POST `/api/auth/child-logout` |
| 처리 | `hw_parent` 쿠키 삭제 | `hw_kid` 쿠키만 삭제 (`hw_device` 유지 → 프로필 선택 화면) |
| Response | `200 { "status": "success", "data": { "next": "/login" } }` | `200 { "status": "success", "data": { "next": "/kid/login" } }` |
| 에러 | 없음 (세션 없어도 200) | 없음 |

#### API-004. 현재 세션 정보

| 항목 | 내용 |
|------|------|
| Method | GET |
| URL | `/api/auth/me` |
| 설명 | 라우팅 분기(정보구조도 4장)에 쓰는 현재 세션 정보. 보호자·아이 세션이 모두 있으면 요청 경로 접두사(`/parent`, `/kid`)에 맞는 세션 기준 |

**Response (200 OK)**

```json
{
  "status": "success",
  "data": {
    "role": "GUARDIAN",
    "guardian": { "id": "uuid", "displayName": "엄마", "isOwner": true },
    "child": null,
    "family": { "id": "uuid", "name": "우리집", "hasChild": true },
    "deviceLinked": false,
    "unreadNotifications": 3
  }
}
```

`role`: `GUARDIAN` / `CHILD`. 세션이 없으면 401 UNAUTHORIZED.

#### API-005·006. 비밀번호 재설정 (P1)

| 항목 | API-005 요청 | API-006 확정 |
|------|--------------|--------------|
| Method / URL | POST `/api/auth/password-reset` | POST `/api/auth/password-reset/confirm` |
| Request | `email` | `token`(메일 링크, 1시간 유효), `newPassword`(8~64자) |
| 처리 | 가입 여부와 관계없이 같은 응답 (계정 존재 노출 방지) | 비밀번호 변경, 해당 보호자의 모든 세션 무효화 |
| Response | `200 { "data": { "sent": true } }` | `200 { "data": { "next": "/login" } }` |
| 에러 | 429 RATE_LIMITED | 400 VALIDATION_ERROR(비밀번호 규칙), 400 BAD_REQUEST(토큰 만료·사용됨) |

> 메일 발송 수단(Supabase Auth 메일 또는 별도 SMTP)은 시스템정의서(#11)에서 확정한다.

#### API-007. 아이 PIN 로그인

| 항목 | 내용 |
|------|------|
| Method | POST |
| URL | `/api/auth/child-login` |
| 설명 | 아이 기기 토큰(`hw_device`)이 있는 기기에서 프로필 + PIN 확인 후 아이 세션(7일) 발급 |

**Request**

| 파라미터 | 타입 | 필수 | 설명 |
|----------|------|------|------|
| childId | string | O | API-015에서 받은 프로필 ID |
| pin | string | O | 숫자 4자리 |

**Response (200 OK)**

```json
{
  "status": "success",
  "data": {
    "child": { "id": "uuid", "name": "민지", "avatar": "bear" },
    "next": "/kid"
  }
}
```

처리: 성공 시 실패 횟수 0으로 초기화, 기기 마지막 사용일 갱신. 실패 시 실패 횟수 +1, 5회째에 5분 잠금 + 보호자 알림(F-041).

**에러 Response**

| 상태 코드 | 에러 코드 | 조건 | kidMessage |
|-----------|-----------|------|------------|
| 401 | DEVICE_NOT_LINKED | 기기 토큰 없음·만료·해제 | "보호자에게 기기 연결을 다시 부탁해 줘" |
| 401 | INVALID_CREDENTIALS | PIN 불일치 (남은 횟수는 알려 주지 않음) | "앗, 다시 한번 눌러 볼까?" |
| 404 | NOT_FOUND | 이 기기 가족의 아이가 아님 | "앗, 잠깐 문제가 생겼어. 다시 해 볼까?" |
| 423 | PIN_LOCKED | 잠금 중 (`data.lockedUntil` 포함) | "잠깐 쉬었다 5분 뒤에 다시 해 보자. 기억이 안 나면 엄마 아빠에게 물어봐!" |

### 2. 아이 프로필·기기

#### API-009. 아이 프로필 생성 / API-010. 수정

| 항목 | API-009 | API-010 |
|------|---------|---------|
| Method / URL | POST `/api/children` | PATCH `/api/children/{id}` |
| Request | `name`(1~10자, 필수), `avatar`(기본 12종 코드, 필수), `pin`(숫자 4자리, 필수) | `name`, `avatar` (선택, 부분 수정). PIN은 API-011 |
| Response | `201 { "data": { "child": { "id", "name", "avatar" }, "weakPin": false } }` | `200 { "data": { "child": {...} } }` |
| 비고 | `weakPin`: 0000, 1234, 1111 등 쉬운 PIN이면 true (저장은 함, 화면에서 경고) | |
| 에러 | 400 VALIDATION_ERROR, 409 CHILD_LIMIT(가족당 1명) | 400, 404 |

#### API-011. PIN 재설정

| 항목 | 내용 |
|------|------|
| Method / URL | PUT `/api/children/{id}/pin` |
| Request | `pin` (숫자 4자리) |
| 처리 | PIN 해시 교체, 실패 횟수·잠금 해제, 이력 기록 |
| Response | `200 { "data": { "weakPin": false, "unlocked": true } }` |
| 에러 | 400 VALIDATION_ERROR, 404 NOT_FOUND |

#### API-012~014. 기기 연결

| 항목 | API-012 목록 | API-013 연결 | API-014 해제 |
|------|--------------|--------------|--------------|
| Method / URL | GET `/api/devices` | POST `/api/devices` | DELETE `/api/devices/{id}` |
| Request | - | `label` (기기 별칭 1~20자, 예: 거실 태블릿) | - |
| 처리 | 연결 기기 목록 | `hw_device` 쿠키 발급(90일), **이 기기의 `hw_parent` 쿠키 삭제**, 기기 정보 저장 | 토큰 무효화, 해당 기기 아이 세션도 무효 |
| Response | `200 { "data": { "devices": [ { "id", "label", "linkedAt", "lastUsedAt", "expiresAt", "isCurrent" } ] } }` | `201 { "data": { "device": {...}, "next": "/kid/login" } }` | `204` |
| 에러 | - | 400 VALIDATION_ERROR, 409 CONFLICT(이미 연결된 기기) | 404 |

#### API-015. 이 기기의 아이 프로필 목록

| 항목 | 내용 |
|------|------|
| Method / URL | GET `/api/devices/current/profiles` |
| 권한 | 기기 (`hw_device`) |
| Response | `200 { "data": { "family": { "name": "우리집" }, "children": [ { "id", "name", "avatar", "locked": false, "lockedUntil": null } ] } }` |
| 에러 | 401 DEVICE_NOT_LINKED (kidMessage: "보호자에게 기기 연결을 다시 부탁해 줘") |

### 3. 가족·초대·이력

#### API-016. 가족 정보

| 항목 | 내용 |
|------|------|
| Method / URL | GET `/api/family` |
| Response | 아래 |

```json
{
  "status": "success",
  "data": {
    "family": { "id": "uuid", "name": "우리집", "createdAt": "..." },
    "guardians": [
      { "id": "uuid", "displayName": "엄마", "email": "m***@example.com", "isOwner": true, "joinedAt": "..." },
      { "id": "uuid", "displayName": "할머니", "email": "g***@example.com", "isOwner": false, "joinedAt": "..." }
    ],
    "child": { "id": "uuid", "name": "민지", "avatar": "bear", "locked": false },
    "me": { "id": "uuid", "isOwner": true }
  }
}
```

> 다른 보호자의 이메일은 가려서(앞 1글자 + ***) 보여 준다.

#### API-017. 보호자 내보내기 / API-018. 가족 삭제

| 항목 | API-017 | API-018 |
|------|---------|---------|
| Method / URL | DELETE `/api/family/members/{id}` | DELETE `/api/family` |
| 권한 | 소유자 | 소유자 |
| Request | - | `confirmName` (가족 이름 재입력) |
| 처리 | 가족 소속 해제, 해당 보호자 세션 무효화. 작성한 이력·칭찬은 "(나간 보호자) 이름"으로 보존 | 가족의 모든 데이터 삭제(아이, 숙제, 원장, 상점, 교환, 이력, 알림, 기기, 사진). 소유자 계정은 삭제하지 않고 가족 소속만 해제(소유자 계정만 남음), 소유자가 아닌 보호자 계정은 삭제, 세션 무효화 |
| Response | `204` | `200 { "data": { "next": "/login" } }` |
| 에러 | 403 OWNER_ONLY, 409 INVALID_STATE(자기 자신), 404 | 403 OWNER_ONLY, 400 VALIDATION_ERROR(이름 불일치) |

#### API-019~021. 초대 링크 관리

| 항목 | API-019 목록 | API-020 생성 | API-021 폐기 |
|------|--------------|--------------|--------------|
| Method / URL | GET `/api/invites` | POST `/api/invites` | DELETE `/api/invites/{id}` |
| 권한 | 소유자 | 소유자 | 소유자 |
| Request | - | `inviteeLabel` (선택, 1~10자, 예: 할머니) | - |
| 처리 | 미사용·미만료 초대 목록 | 128비트 이상 무작위 코드, 7일 만료, 1회 사용 | 즉시 무효 |
| Response | `200 { "data": { "invites": [ { "id", "inviteeLabel", "url", "expiresAt", "createdAt" } ] } }` | `201 { "data": { "invite": { "id", "url": "https://.../invite/{code}", "expiresAt" } } }` | `204` |
| 에러 | 403 OWNER_ONLY | 403 OWNER_ONLY, 409 LIMIT_EXCEEDED(대기 5개) | 403, 404 |

#### API-022. 초대 링크 확인

| 항목 | 내용 |
|------|------|
| Method / URL | GET `/api/invites/{code}` |
| 권한 | 공개 |
| Response | `200 { "data": { "familyName": "우리집", "inviterName": "엄마", "inviteeLabel": "할머니", "expiresAt": "...", "isLoggedIn": false } }` |
| 에러 | 410 INVITE_INVALID. `data.reason`으로 이유 구분: `MALFORMED`(형식 오류), `NOT_FOUND`, `USED`, `EXPIRED`, `REVOKED`, 429 RATE_LIMITED (같은 IP 10분 30회) |

#### API-023. 초대 수락

| 항목 | 내용 |
|------|------|
| Method | POST |
| URL | `/api/invites/{code}/accept` |
| 설명 | 세 가지 경우를 한 API로 처리: ① 이미 로그인한 보호자 ② 기존 계정 로그인 ③ 신규 가입 |

**Request**

| 파라미터 | 타입 | 필수 | 설명 |
|----------|------|------|------|
| mode | string | O | `SESSION`(이미 로그인) / `LOGIN` / `SIGNUP` |
| email | string | LOGIN·SIGNUP | |
| password | string | LOGIN·SIGNUP | |
| displayName | string | SIGNUP | 1~10자 |

**Response (200 OK)**

```json
{
  "status": "success",
  "data": {
    "guardian": { "id": "uuid", "displayName": "할머니", "isOwner": false },
    "family": { "id": "uuid", "name": "우리집" },
    "next": "/parent"
  }
}
```

처리: 코드 사용 처리 + 가족 합류 + 보호자 세션 쿠키 발급 + 가족 보호자 전원에게 합류 알림. 모두 한 트랜잭션.

**에러 Response**

| 상태 코드 | 에러 코드 | 조건 |
|-----------|-----------|------|
| 400 | VALIDATION_ERROR | mode별 필수값 누락 |
| 401 | INVALID_CREDENTIALS | LOGIN 정보 불일치 |
| 409 | EMAIL_EXISTS | SIGNUP인데 가입된 이메일 (화면에서 LOGIN으로 전환 안내) |
| 409 | ALREADY_IN_FAMILY | 다른 가족 소속 계정 (같은 가족이면 200 + next=/parent) |
| 410 | INVITE_INVALID | 만료·폐기·사용됨 |

#### API-024. 변경 이력

| 항목 | 내용 |
|------|------|
| Method / URL | GET `/api/history?type=&targetId=&from=&to=&cursor=&limit=` |
| Query | `type`: HOMEWORK, CHECK, POINT, REWARD, EXCHANGE, BONUS, FAMILY (복수는 쉼표) / `targetId`: 특정 대상의 "이력 보기" |
| Response | 아래 |

```json
{
  "status": "success",
  "data": {
    "items": [
      {
        "id": "uuid",
        "type": "CHECK",
        "targetId": "uuid",
        "summary": "수학 익힘을 완료로 바꿈",
        "before": { "status": "TODO" },
        "after": { "status": "DONE" },
        "actor": { "type": "GUARDIAN", "id": "uuid", "name": "아빠", "left": false },
        "createdAt": "2027-01-16T20:10:00+09:00"
      }
    ],
    "nextCursor": "string | null"
  }
}
```

### 4. 과목

#### API-025~027. 과목 목록·추가·수정

| 항목 | API-025 목록 | API-026 추가 | API-027 수정 |
|------|--------------|--------------|--------------|
| Method / URL | GET `/api/subjects?includeHidden=false` | POST `/api/subjects` | PATCH `/api/subjects/{id}` |
| Request | - | `name`(1~10자), `icon`(아이콘 코드), `color`(팔레트 코드) | `name`, `icon`, `color`, `hidden`(bool), `sortOrder`(int) 부분 수정 |
| Response | `200 { "data": { "subjects": [ { "id", "name", "icon", "color", "hidden", "sortOrder", "homeworkCount" } ] } }` | `201 { "data": { "subject": {...} } }` | `200 { "data": { "subject": {...} } }` |
| 에러 | - | 400, 409 CONFLICT(같은 이름), 409 LIMIT_EXCEEDED(20개) | 400, 404, 409 CONFLICT |

> 과목 삭제 API는 두지 않는다. 숙제가 연결된 과목은 숨기기(`hidden: true`)로 처리한다 (F-012).

### 5. 숙제 (보호자)

#### API-028. 기간별 숙제 목록

| 항목 | 내용 |
|------|------|
| Method | GET |
| URL | `/api/homeworks?from=2027-01-11&to=2027-01-17&status=&subjectId=` |
| 설명 | 캘린더(SCR-004)와 체크 확인(SCR-006)에 쓴다. 기간은 최대 42일(월간 보기 6주) |

**Response (200 OK)**

```json
{
  "status": "success",
  "data": {
    "from": "2027-01-11",
    "to": "2027-01-17",
    "days": [
      {
        "date": "2027-01-11",
        "total": 3, "done": 2, "excluded": 0,
        "homeworks": [ { "...": "Homework 객체" } ],
        "cheers": [ { "id": "uuid", "message": "오늘도 멋졌어!", "author": { "name": "할머니" } } ]
      }
    ],
    "judgedPeriods": [ { "id": "uuid", "start": "2027-01-04", "end": "2027-01-10" } ]
  }
}
```

`judgedPeriods`: 조회 기간과 겹치는 판정 완료 기간. 화면에서 수정 시 재판정 안내(LYR-008)에 사용.

**에러 Response**

| 상태 코드 | 에러 코드 | 조건 |
|-----------|-----------|------|
| 400 | VALIDATION_ERROR | 날짜 형식 오류, from > to, 42일 초과 |

#### API-029. 숙제 등록

| 항목 | 내용 |
|------|------|
| Method / URL | POST `/api/homeworks` |
| 설명 | 숙제 1건 등록. 반복은 API-032 |

**Request**

| 파라미터 | 타입 | 필수 | 설명 |
|----------|------|------|------|
| subjectId | string | O | 숨김 과목 불가 |
| title | string | O | 1~30자 |
| amount | string | X | 0~30자 |
| startDate | string\|null | X | 기간 숙제의 시작하는 날. 없거나 `dueDate`와 같으면 하루 숙제. 기간은 최대 92일 |
| dueDate | string | O | 숙제할 날(기간 숙제는 끝나는 날). `YYYY-MM-DD`, 오늘 기준 1년 이내 (과거 날짜 허용: 보호자 기록 보정용) |
| points | integer | X | 1~5, 기본 1 |

**Response (201 Created)**

```json
{ "status": "success", "data": { "homework": { "...": "Homework 객체" }, "inJudgedPeriod": false } }
```

**에러 Response**

| 상태 코드 | 에러 코드 | 조건 |
|-----------|-----------|------|
| 400 | VALIDATION_ERROR | 필수값 누락, 범위 밖 |
| 404 | NOT_FOUND | 과목 없음 |

#### API-030. 숙제 수정·날짜 옮기기

| 항목 | 내용 |
|------|------|
| Method / URL | PATCH `/api/homeworks/{id}` |
| Request | `subjectId`, `title`, `amount`, `dueDate`, `points` 부분 수정 |
| 처리 | 1) 반복 묶음 소속이면 `isSeriesException=true`로 표시 (이후 묶음 수정에서 덮어쓰지 않음) 2) 완료 숙제의 `points`를 바꾸면 차액만큼 HW_EARN/HW_REVOKE 3) 완료·제외 숙제의 `dueDate` 변경 불가 (F-018) |
| Response | `200 { "data": { "homework": {...}, "points": PointSummary, "inJudgedPeriod": true } }` |

| 상태 코드 | 에러 코드 | 조건 |
|-----------|-----------|------|
| 400 | VALIDATION_ERROR | 범위 밖 |
| 404 | NOT_FOUND | |
| 409 | INVALID_STATE | 완료·제외 숙제의 날짜(startDate·dueDate) 변경 |

#### API-074. 못 한 숙제 다른 날로 옮기기

| 항목 | 내용 |
|------|------|
| Method / URL | POST `/api/homeworks/{id}/move` |
| Request | `{ "toDate": "2027-01-12" }` |
| 처리 | 날짜만 바꾸고 이름·과목·분량·포인트는 유지. 오늘이나 지난 날짜의 미완료(TODO) 숙제만 가능. 반복 숙제는 다음 반복분과 겹치므로 제외. 변경 이력에 `action: MOVE, fromDate, toDate`를 남기고 미룬 횟수는 이 이력에서 센다 |
| Response | `200 { "data": { "homework": Homework } }`. 보호자용 Homework에 `moveCount`(미룬 횟수), `movedFrom`(직전 날짜) 포함. 아이용 API-040 `today[]`에는 횟수 없이 `fromYesterday`만 포함 |
| 에러 | 400 VALIDATION_ERROR (`toDate`가 원래 날짜 이전·과거·1년 초과), 404 NOT_FOUND, 409 INVALID_STATE (반복·완료·제외·아직 오지 않은 숙제) |

#### API-031. 숙제 삭제

| 항목 | 내용 |
|------|------|
| Method / URL | DELETE `/api/homeworks/{id}` |
| 처리 | 완료 숙제였다면 HW_REVOKE 후 삭제(원장 기록은 남고 ref는 "삭제된 숙제"로 표시). 연결된 칭찬·사진도 삭제 |
| Response | `200 { "data": { "points": PointSummary, "inJudgedPeriod": false } }` |
| 에러 | 404 NOT_FOUND |

#### API-032. 반복 숙제 등록

| 항목 | 내용 |
|------|------|
| Method / URL | POST `/api/homework-series` |

**Request**

| 파라미터 | 타입 | 필수 | 설명 |
|----------|------|------|------|
| subjectId, title, amount, points | | | API-029와 동일 |
| weekdays | integer[] | O | 1(월) ~ 7(일), 1개 이상 |
| startDate | string | O | `YYYY-MM-DD` |
| endDate | string | O | startDate 이후, 최대 3개월(92일) 범위 |

**Response (201 Created)**

```json
{ "status": "success", "data": { "series": { "id": "uuid", "weekdays": [1, 3, 5], "startDate": "2027-01-11", "endDate": "2027-02-28" }, "createdCount": 21 } }
```

| 상태 코드 | 에러 코드 | 조건 |
|-----------|-----------|------|
| 400 | VALIDATION_ERROR | 요일 없음, 기간 역전, 3개월 초과, 생성 결과 0건 |
| 404 | NOT_FOUND | 과목 없음 |

#### API-033. 반복 숙제 수정 / API-034. 삭제

| 항목 | API-033 | API-034 |
|------|---------|---------|
| Method / URL | PATCH `/api/homework-series/{id}` | DELETE `/api/homework-series/{id}?scope=&fromDate=` |
| Request | `scope`: `ONE` / `FOLLOWING` (필수), `fromDate`(필수, 기준 숙제 날짜), 변경 필드(`subjectId`, `title`, `amount`, `points`, `weekdays`, `endDate`) | Query: `scope`, `fromDate` |
| 처리 | `ONE`: 해당 날짜 숙제만 수정(API-030과 동일). `FOLLOWING`: fromDate 이후 숙제 중 **미완료·제외이면서 개별 수정되지 않은 숙제**에 적용. `weekdays`·`endDate` 변경 시 이후 숙제를 다시 생성 | `ONE`: 해당 날짜 1건. `FOLLOWING`: fromDate 이후 미완료·제외 숙제 삭제, 묶음 endDate를 fromDate 전날로 단축. 완료 숙제는 남김 |
| Response | `200 { "data": { "updatedCount": 12, "skippedCount": 2 } }` | `200 { "data": { "deletedCount": 9, "keptCount": 3 } }` |
| 에러 | 400 VALIDATION_ERROR, 404 | 400, 404 |

#### API-035. 주 계획 복사

| 항목 | 내용 |
|------|------|
| Method / URL | POST `/api/homeworks/copy-week` |
| 설명 | `dryRun=true`로 미리보기(LYR-003), 사용자가 고른 항목으로 `dryRun=false` 실행 |

**Request**

| 파라미터 | 타입 | 필수 | 설명 |
|----------|------|------|------|
| sourceWeekStart | string | O | 원본 주 월요일 날짜 |
| targetWeekStart | string | O | 대상 주 월요일 날짜 |
| dryRun | boolean | O | true: 미리보기만 |
| homeworkIds | string[] | dryRun=false일 때 O | 복사할 원본 숙제 ID |

**Response (200 OK)**

```json
{
  "status": "success",
  "data": {
    "preview": [ { "sourceId": "uuid", "title": "수학 익힘", "subjectName": "수학", "targetDate": "2027-01-18", "defaultSelected": true } ],
    "targetHasHomeworks": true,
    "createdCount": 0
  }
}
```

처리: 같은 요일로 날짜 이동, 모두 TODO, 반복 묶음과 연결하지 않음. 제외 상태 원본은 `defaultSelected=false`.

| 상태 코드 | 에러 코드 | 조건 |
|-----------|-----------|------|
| 400 | VALIDATION_ERROR | 월요일이 아닌 날짜, 같은 주, homeworkIds 누락 |
| 409 | CONFLICT | 원본 주에 숙제 없음 (`data.sourceEmpty=true`) |

#### API-036. 제외 처리 / API-037. 제외 취소

| 항목 | API-036 | API-037 |
|------|---------|---------|
| Method / URL | POST `/api/homeworks/{id}/exclude` | DELETE `/api/homeworks/{id}/exclude` |
| Request | `reason` (선택, 0~20자) | - |
| 처리 | 상태 EXCLUDED. 완료였다면 HW_REVOKE | 상태 TODO로 복귀 (포인트 자동 재적립 없음, 필요 시 체크) |
| Response | `200 { "data": { "homework": {...}, "points": PointSummary, "inJudgedPeriod": false } }` | 동일 |
| 에러 | 404 | 404, 409 INVALID_STATE(제외 상태 아님) |

> 여러 숙제를 한 번에 제외할 때는 화면에서 API-036을 반복 호출한다 (MVP에서는 일괄 API를 두지 않음).

#### API-038. 보호자 체크 수정

| 항목 | 내용 |
|------|------|
| Method / URL | PUT `/api/homeworks/{id}/check` |
| 설명 | 날짜 제한 없이 완료·미완료로 바꾼다. 아이에게 보일 한 줄을 남길 수 있다 |

**Request**

| 파라미터 | 타입 | 필수 | 설명 |
|----------|------|------|------|
| done | boolean | O | true: 완료 / false: 미완료 |
| messageToChild | string | X | 0~50자 |

**Response (200 OK)**

```json
{
  "status": "success",
  "data": {
    "homework": { "...": "Homework 객체" },
    "points": { "balance": 0, "reserved": 0, "available": 0, "debt": 2 },
    "debtCreated": 2,
    "inJudgedPeriod": true,
    "changed": true
  }
}
```

처리: 상태가 이미 목표와 같으면 `changed=false`(포인트·알림 없음). 바뀌면 HW_EARN/HW_REVOKE, 이력, 아이 알림("엄마가 수학 익힘을 다시 보자고 했어" + messageToChild).

| 상태 코드 | 에러 코드 | 조건 |
|-----------|-----------|------|
| 404 | NOT_FOUND | |
| 409 | INVALID_STATE | 제외된 숙제 (제외 취소 후 체크) |

#### API-039. 보호자 홈 요약

| 항목 | 내용 |
|------|------|
| Method / URL | GET `/api/parent/home` |
| 설명 | SCR-003 한 화면에 필요한 정보를 한 번에 조회 (NFR-001 2초 이내) |

**Response (200 OK)**

```json
{
  "status": "success",
  "data": {
    "today": { "date": "2027-01-11", "total": 3, "done": 1, "homeworks": [ { "...": "Homework 객체" } ] },
    "points": { "balance": 25, "reserved": 20, "available": 5, "debt": 0 },
    "bonus": { "...": "BonusProgress 객체" },
    "pendingExchanges": [ { "...": "Exchange 객체 (REQUESTED)" } ],
    "approvedNotDelivered": 1,
    "recentJudgement": { "periodId": "uuid", "result": "ACHIEVED", "bonusPoints": 10, "unseen": true },
    "unreadNotifications": 2,
    "onboardingTips": [ "ADD_FIRST_HOMEWORK", "INVITE_GUARDIAN" ]
  }
}
```

### 6. 아이

#### API-040. 오늘의 숙제

| 항목 | 내용 |
|------|------|
| Method / URL | GET `/api/child/today` |
| 설명 | 아이 홈(SCR-102) 전체 데이터. 오늘 = 한국 시간 기준 날짜 |

**Response (200 OK)**

```json
{
  "status": "success",
  "data": {
    "child": { "id": "uuid", "name": "민지", "avatar": "bear" },
    "date": "2027-01-11",
    "greeting": "오늘 숙제 3개! 어떤 것부터 할까?",
    "today": [
      { "id": "uuid", "subject": { "name": "수학", "icon": "calculator", "color": "blue" }, "title": "수학 익힘", "amount": "1~10번", "points": 1, "done": false, "canCheck": true, "sortOrder": 1, "messageFromGuardian": null }
    ],
    "upcoming": [ { "id": "uuid", "title": "독서록", "dueDate": "2027-01-12", "done": false, "canCheck": true } ],
    "remaining": 2,
    "allDone": false,
    "stars": { "balance": 25, "reserved": 20, "available": 5 },
    "bonus": { "...": "BonusProgress 객체" },
    "recentCheers": [ { "message": "오늘도 멋졌어!", "authorName": "할머니", "createdAt": "..." } ],
    "showWeeklyReviewCard": false,
    "streakDays": 5,
    "unreadNews": 1
  }
}
```

| 필드 | 설명 |
|------|------|
| today | 오늘 할 숙제, 제외 숙제 미포함. 기간 숙제는 시작하는 날부터 다 할 때까지 매일, 그리고 끝나는 날에 포함(`startDate`·`dueDate`로 구분). 정렬: sortOrder(보호자가 정한 순서) → 등록순. 완료해도 자리를 옮기지 않는다(같은 자리를 다시 눌러 되돌릴 수 있게) |
| upcoming | 내일 숙제만(기간 숙제는 내일 시작하는 것) ("내일 숙제, 미리 해도 돼" 영역). 완료한 숙제도 `done: true`로 내려주고, 화면에서 방금 누른 것 외에는 감춘다 |
| stars | PointSummary에서 `debt` 제외 |
| showWeeklyReviewCard | 금·토·일이면 true |
| greeting | 서버가 상황별 문구 풀에서 골라 제공 (문구 목록은 화면설계서 부록) |

#### API-041. 아이 체크·해제

| 항목 | 내용 |
|------|------|
| Method / URL | PUT `/api/child/homeworks/{id}/check` |
| 설명 | 오늘 마감 또는 마감 전 숙제만 완료·해제. 체크 즉시 달성 인정 (F-020) |

**Request**

| 파라미터 | 타입 | 필수 | 설명 |
|----------|------|------|------|
| done | boolean | O | true: 완료 / false: 해제 |

**Response (200 OK)**

```json
{
  "status": "success",
  "data": {
    "homeworkId": "uuid",
    "done": true,
    "changed": true,
    "earned": 1,
    "praise": "우와, 하나 끝! 별 1개 받았어",
    "remaining": 1,
    "allDone": false,
    "milestone": null,
    "stars": { "balance": 26, "reserved": 20, "available": 6 },
    "bonus": { "...": "BonusProgress 객체" }
  }
}
```

| 필드 | 설명 |
|------|------|
| changed | 이미 같은 상태였으면 false (포인트 변동 없음, C-7) |
| earned | 이번 요청으로 적립된 별 (해제 시 0, 회수 사실은 응답에 넣지 않음) |
| milestone | 연속 달성 3·7·14·30일 달성 시 `{ "streakDays": 7 }`, 아니면 null |

**에러 Response**

| 상태 코드 | 에러 코드 | 조건 | kidMessage |
|-----------|-----------|------|------------|
| 403 | PAST_DUE | 마감 지난 숙제 | "지난 숙제는 엄마 아빠가 바꿀 수 있어" |
| 404 | NOT_FOUND | 없음·제외됨 | "앗, 이 숙제를 찾을 수 없어" |
| 401 | UNAUTHORIZED | 아이 세션 만료 | (화면이 /kid/login으로 이동) |

#### API-042. 하루 숙제 순서 저장 (P1)

| 항목 | 내용 |
|------|------|
| Method / URL | PUT `/api/homeworks/order` (보호자) |
| Request | `date`, `homeworkIds`(string[], 그날 숙제 전체 ID를 원하는 순서로. 제외 숙제 포함) |
| Response | `200 { "data": { "saved": true } }` |
| 에러 | 400 VALIDATION_ERROR (그날 숙제 목록과 불일치) |

#### API-043. 메모·사진 인증 (P1)

| 항목 | 내용 |
|------|------|
| Method / URL | POST `/api/child/homeworks/{id}/proof` (`multipart/form-data`) |
| Request | `memo`(0~50자), `photo`(image/jpeg·png·webp, 500KB 이하. 기기에서 긴 변 1280px로 압축 후 전송) |
| 처리 | 가족 전용 비공개 저장소에 저장, 기존 사진 교체. 조회는 Homework 객체의 서명 URL(10분)로만 |
| Response | `201 { "data": { "proof": { "memo": "...", "photoUrl": "서명 URL" } } }` |
| 에러 | 413 PAYLOAD_TOO_LARGE (kidMessage: "사진이 너무 커. 다시 찍어 볼까?"), 400 VALIDATION_ERROR(형식), 403 PAST_DUE |

### 7. 포인트

#### API-044. 포인트 요약

| 항목 | 내용 |
|------|------|
| Method / URL | GET `/api/points/summary` |
| Response (보호자) | `200 { "data": { "balance": 25, "reserved": 20, "available": 5, "debt": 0 } }` |
| Response (아이) | `200 { "data": { "balance": 25, "reserved": 20, "available": 5 } }` (debt 없음) |

#### API-045. 포인트 원장 내역

| 항목 | 내용 |
|------|------|
| Method / URL | GET `/api/points/ledger?from=&to=&type=&cursor=&limit=` |
| Response | `200 { "data": { "items": [ LedgerEntry ], "nextCursor": "..." } }` |
| 비고 | 아이용 내역은 API-067(표시 대상 유형만, 회수 상쇄 처리)을 쓴다 |

#### API-046. 보호자 포인트 조정

| 항목 | 내용 |
|------|------|
| Method / URL | POST `/api/points/adjust` |

**Request**

| 파라미터 | 타입 | 필수 | 설명 |
|----------|------|------|------|
| direction | string | O | `PLUS` / `MINUS` |
| amount | integer | O | 1~100 |
| reason | string | O | 1~30자 |
| showToChild | boolean | X | PLUS일 때만 의미. 기본 true |

**Response (200 OK)**

```json
{ "status": "success", "data": { "entry": { "...": "LedgerEntry" }, "points": { "balance": 30, "reserved": 0, "available": 30, "debt": 0 }, "debtCreated": 0 } }
```

| 상태 코드 | 에러 코드 | 조건 |
|-----------|-----------|------|
| 400 | VALIDATION_ERROR | 사유 누락, 범위 밖 |

### 8. 보너스

#### API-047. 보너스 규칙 조회 / API-048. 저장

| 항목 | API-047 | API-048 |
|------|---------|---------|
| Method / URL | GET `/api/bonus-rule` | PUT `/api/bonus-rule` |
| Request | - | 아래 표 |
| Response | `200 { "data": { "current": BonusRule, "next": BonusRule \| null } }` | `200 { "data": { "current": BonusRule, "next": BonusRule \| null, "appliesFrom": "2027-01-18" } }` |

**BonusRule / API-048 Request**

| 파라미터 | 타입 | 필수 | 설명 |
|----------|------|------|------|
| enabled | boolean | O | 사용 여부 |
| periodType | string | O | `WEEKLY` / `MONTHLY` / `CUSTOM` |
| customStart, customEnd | string | CUSTOM일 때 O | customEnd는 오늘 이후 |
| criteriaType | string | O | `RATE` / `COUNT` |
| criteriaValue | integer | O | RATE: 50~100, COUNT: 1~200 |
| bonusPoints | integer | O | 1~100 |

처리 (F-028):
- 규칙이 꺼져 있다가 처음 켜면 이번 기간(이번 주 월요일 / 이번 달 1일 / customStart)부터 적용 → `current` 갱신
- 켜진 상태에서 내용을 바꾸면 `next`에 저장하고 다음 기간 시작일(`appliesFrom`)부터 적용. 이번 기간은 기존 규칙 유지
- 끄면 진행 중 기간은 판정하지 않음 (`current.enabled=false`)

| 상태 코드 | 에러 코드 | 조건 |
|-----------|-----------|------|
| 400 | VALIDATION_ERROR | 범위 밖, CUSTOM 날짜 누락·과거 |

#### API-049. 진행률

| 항목 | 내용 |
|------|------|
| Method / URL | GET `/api/bonus/progress` |
| Response | `200 { "data": BonusProgress }` (규칙 꺼짐: `{ "enabled": false }`) |

#### API-050. 판정 결과 목록

| 항목 | 내용 |
|------|------|
| Method / URL | GET `/api/bonus/periods?cursor=&limit=` |
| Response | 아래 |

```json
{
  "status": "success",
  "data": {
    "items": [
      {
        "id": "uuid",
        "start": "2027-01-04", "end": "2027-01-10",
        "criteria": { "type": "RATE", "value": 80 },
        "total": 14, "done": 12, "excluded": 1, "rate": 92.3,
        "result": "ACHIEVED",
        "paidPoints": 10,
        "judgedAt": "2027-01-11T07:30:00+09:00",
        "judgedBy": "SYSTEM",
        "overridden": false
      }
    ],
    "nextCursor": null
  }
}
```

`result`: `ACHIEVED` 달성 / `NOT_ACHIEVED` 미달성 / `NO_HOMEWORK` 판정 없음.

#### API-051. 재판정 / API-052. 직접 수정

| 항목 | API-051 재판정 | API-052 직접 수정 |
|------|----------------|-------------------|
| Method / URL | POST `/api/bonus/periods/{id}/rejudge` | POST `/api/bonus/periods/{id}/override` |
| Request | - | `action`: `PAY` / `REVOKE`, `reason`(1~30자) |
| 처리 | 현재 숙제 상태로 다시 계산. 결과가 달성으로 바뀌면 BONUS, 미달성으로 바뀌면 BONUS_REVOKE. 같으면 변화 없음 | PAY: 미지급이면 BONUS. REVOKE: 지급됐으면 BONUS_REVOKE. 이미 목표 상태면 변화 없음 |
| Response | `200 { "data": { "period": {...}, "changed": true, "points": PointSummary } }` | 동일 |
| 에러 | 404 | 400 VALIDATION_ERROR, 404 |

> 지급 시 아이 알림, 회수 시 아이 알림 없음 (F-031).

#### API-053. 보조 일괄 판정 (선택)

| 항목 | 내용 |
|------|------|
| Method / URL | GET `/api/cron/bonus-judge` |
| 권한 | `Authorization: Bearer {CRON_SECRET}` (Vercel Cron 전용) |
| 처리 | 모든 가족의 미판정 기간 판정. 공통 동작 1과 같은 함수, 같은 고유 제약으로 중복 없음 |
| Response | `200 { "data": { "families": 1, "judged": 1 } }` |
| 비고 | 사용 여부와 실행 시각(예: 매일 00:10 KST)은 시스템정의서(#11)에서 확정. 미사용 시 라우트를 만들지 않는다 |

### 9. 상점·교환

#### API-054~057. 상점 상품 관리 (보호자)

| 항목 | API-054 목록 | API-055 등록 | API-056 수정 | API-057 삭제 |
|------|--------------|--------------|--------------|--------------|
| Method / URL | GET `/api/rewards?includeSamples=false` | POST `/api/rewards` | PATCH `/api/rewards/{id}` | DELETE `/api/rewards/{id}` |
| Request | `includeSamples`: true면 예시 상품 제안 목록 포함 | `name`(1~20자), `cost`(1~1000), `emoji` 또는 `imageId`(둘 중 하나), `description`(0~50자) | 위 필드 + `soldOut`(bool), `sortOrder` 부분 수정 | - |
| Response | `200 { "data": { "rewards": [ { "id", "name", "cost", "emoji", "imageUrl", "description", "soldOut", "sortOrder", "pendingCount" } ], "samples": [ ... ] } }` | `201 { "data": { "reward": {...}, "cashLikeWarning": false } }` | `200 { "data": { "reward": {...} } }` | `204` |
| 에러 | - | 400, 409 LIMIT_EXCEEDED(50개) | 400, 404 | 404, 409 HAS_PENDING_EXCHANGE |

> `cashLikeWarning`: 이름에 "원", "용돈", "현금" 등이 있으면 true (저장은 함, 화면에서 현금 제외 원칙 안내). 상품 이미지는 시스템정의서에서 정하는 업로드 방식으로 먼저 올리고 `imageId`를 받는다.

#### API-058. 상점 구경 (아이)

| 항목 | 내용 |
|------|------|
| Method / URL | GET `/api/child/rewards` |
| Response | 아래 |

```json
{
  "status": "success",
  "data": {
    "stars": { "balance": 25, "reserved": 20, "available": 5 },
    "rewards": [
      { "id": "uuid", "name": "아이스크림", "cost": 10, "emoji": "ice_cream", "description": "주말에 하나!", "soldOut": false, "canRequest": false, "starsNeeded": 5 }
    ],
    "myPending": [ { "...": "Exchange 객체 (REQUESTED)" } ]
  }
}
```

정렬: 필요 포인트 낮은 순, 품절은 맨 뒤. `starsNeeded` = max(cost - available, 0).

#### API-059. 교환 신청

| 항목 | 내용 |
|------|------|
| Method / URL | POST `/api/child/exchanges` |

**Request**

| 파라미터 | 타입 | 필수 | 설명 |
|----------|------|------|------|
| rewardId | string | O | |
| expectedCost | integer | O | 화면에 보인 필요 포인트 (가격 변경 감지) |

**Response (201 Created)**

```json
{ "status": "success", "data": { "exchange": { "...": "Exchange 객체 (REQUESTED)" }, "stars": { "balance": 25, "reserved": 30, "available": 0 }, "message": "신청 완료! 엄마 아빠가 확인하면 받을 수 있어" } }
```

처리: 트랜잭션 안에서 available ≥ cost 재확인 → 교환 생성 → reserved 증가 → 보호자 전원 알림.

| 상태 코드 | 에러 코드 | 조건 | kidMessage |
|-----------|-----------|------|------------|
| 409 | NOT_ENOUGH_POINTS | available < cost | "별 5개 더 모으면 돼!" |
| 409 | REWARD_UNAVAILABLE | 품절·삭제 | "지금은 품절이야" |
| 409 | PRICE_CHANGED | expectedCost ≠ 현재 cost (`data.currentCost` 포함) | "별 개수가 바뀌었어. 다시 확인해 줘" |

#### API-060. 교환 신청 취소 (아이, P1)

| 항목 | 내용 |
|------|------|
| Method / URL | POST `/api/child/exchanges/{id}/cancel` |
| 처리 | REQUESTED일 때만. 상태 CANCELED_BY_CHILD, reserved 해제, 보호자 알림 |
| Response | `200 { "data": { "exchange": {...}, "stars": {...}, "message": "신청을 취소했어. 별은 그대로야" } }` |
| 에러 | 409 INVALID_STATE (kidMessage: "엄마 아빠가 벌써 확인했어"), 404 |

#### API-061. 교환 목록 (보호자)

| 항목 | 내용 |
|------|------|
| Method / URL | GET `/api/exchanges?status=REQUESTED,APPROVED&cursor=&limit=` |
| Response | `200 { "data": { "items": [ Exchange ], "counts": { "REQUESTED": 1, "APPROVED": 1 }, "nextCursor": null } }` |

#### API-062. 승인 (바로 주기 포함)

| 항목 | 내용 |
|------|------|
| Method / URL | POST `/api/exchanges/{id}/approve` |

**Request**

| 파라미터 | 타입 | 필수 | 설명 |
|----------|------|------|------|
| deliverNow | boolean | X | true면 승인 + 지급 완료를 한 번에 ("바로 주기"). 기본 false |
| messageToChild | string | X | 0~50자 |

**Response (200 OK)**

```json
{ "status": "success", "data": { "exchange": { "...": "Exchange 객체 (APPROVED 또는 DELIVERED)" }, "points": { "balance": 5, "reserved": 0, "available": 5, "debt": 0 } } }
```

처리: 트랜잭션 + 행 잠금 → 상태가 REQUESTED인지 확인 → reserved 해제 → EXCHANGE 차감(잔액이 cost 이상일 때만) → 상태 변경 → 아이 알림.

| 상태 코드 | 에러 코드 | 조건 |
|-----------|-----------|------|
| 409 | NOT_ENOUGH_POINTS | 신청 후 회수로 잔액 < cost ("포인트가 부족해요. 거절하거나 포인트를 조정해 주세요") |
| 409 | ALREADY_PROCESSED | 다른 보호자가 먼저 승인·거절 (`data.exchange`에 현재 상태) |
| 409 | INVALID_STATE | 아이가 취소한 신청 |
| 404 | NOT_FOUND | |

#### API-063. 거절 / API-064. 지급 완료 / API-065. 교환 취소

| 항목 | API-063 거절 | API-064 지급 완료 | API-065 교환 취소 |
|------|--------------|-------------------|-------------------|
| Method / URL | POST `/api/exchanges/{id}/reject` | POST `/api/exchanges/{id}/deliver` | POST `/api/exchanges/{id}/cancel` |
| Request | `messageToChild` (선택, 0~50자, 예: "이번 주말에 하자!") | - | `reason` (선택, 0~30자) |
| 가능한 상태 | REQUESTED | APPROVED | APPROVED, DELIVERED |
| 처리 | reserved 해제, 차감 없음, REJECTED, 아이 알림 | DELIVERED, 아이 알림 | EXCHANGE_REFUND(갚을 포인트 먼저 메움), CANCELED_REFUNDED, 이력, 아이 알림 |
| Response | `200 { "data": { "exchange": {...}, "points": PointSummary } }` | 동일 | 동일 |
| 에러 | 409 ALREADY_PROCESSED, 409 INVALID_STATE, 404 | 409 INVALID_STATE, 404 | 409 INVALID_STATE(이미 취소 등), 404 |

> 같은 목표 상태로 다시 요청하면(예: DELIVERED에 deliver) 200과 현재 상태를 돌려준다 (C-7).

### 10. 리포트

#### API-066. 보호자 리포트

| 항목 | 내용 |
|------|------|
| Method / URL | GET `/api/reports?from=&to=` (최대 366일) |
| Response | 아래 |

```json
{
  "status": "success",
  "data": {
    "range": { "from": "2027-01-01", "to": "2027-01-31" },
    "summary": { "total": 60, "done": 51, "excluded": 3, "rate": 89.5 },
    "bySubject": [ { "subjectId": "uuid", "name": "수학", "color": "blue", "total": 20, "done": 18, "excluded": 1 } ],
    "streak": { "current": 5, "best": 12 },
    "weeklyTrend": [ { "weekStart": "2026-12-07", "rate": 75.0 } ],
    "bonusResults": [ { "periodId": "uuid", "start": "2027-01-04", "end": "2027-01-10", "result": "ACHIEVED", "paidPoints": 10 } ],
    "points": { "earned": 61, "used": 40 }
  }
}
```

| 필드 | 설명 |
|------|------|
| rate | 기간 안에 마감인 숙제 기준, 제외 반영 (F-029와 같은 공식) |
| streak | 그날 마감 숙제를 모두 완료(제외 반영)한 날이 이어진 수. 숙제 없는 날은 건너뜀 |
| weeklyTrend | 조회 기간과 관계없이 최근 8주 |

| 상태 코드 | 에러 코드 | 조건 |
|-----------|-----------|------|
| 400 | VALIDATION_ERROR | 날짜 오류, 366일 초과 |

#### API-067. 아이 내 기록

| 항목 | 내용 |
|------|------|
| Method / URL | GET `/api/child/records?cursor=&limit=` |
| Response | 아래 |

```json
{
  "status": "success",
  "data": {
    "streakDays": 5,
    "stars": { "balance": 25, "reserved": 20, "available": 5 },
    "history": [
      { "type": "HW_EARN", "text": "수학 익힘 끝!", "stars": 1, "createdAt": "..." },
      { "type": "BONUS", "text": "이번 주 보너스!", "stars": 10, "createdAt": "..." },
      { "type": "EXCHANGE", "text": "게임 30분으로 바꿨어", "stars": -20, "createdAt": "..." }
    ],
    "exchanges": [ { "...": "Exchange 객체 (최근 10건)" } ],
    "nextCursor": null
  }
}
```

처리: 표시 대상 유형(HW_EARN, BONUS, EXCHANGE, EXCHANGE_REFUND, 아이에게 보이기로 한 ADJUST_PLUS)만 포함. HW_REVOKE로 회수된 적립은 해당 HW_EARN과 함께 목록에서 빼고, BONUS_REVOKE·ADJUST_MINUS·갚을 포인트는 넣지 않는다 (F-038).

#### API-068. 주간 돌아보기

| 항목 | 내용 |
|------|------|
| Method / URL | GET `/api/child/weekly-review?weekStart=2027-01-11` (생략 시 이번 주) |
| Response | 아래 |

```json
{
  "status": "success",
  "data": {
    "weekStart": "2027-01-11",
    "weekEnd": "2027-01-17",
    "doneCount": 12,
    "bySubject": [ { "name": "수학", "icon": "calculator", "doneCount": 5 } ],
    "starsEarned": 22,
    "cheers": [ { "message": "꾸준히 하는 모습 최고야", "authorName": "아빠", "createdAt": "..." } ],
    "headline": "이번 주 숙제 12개 해냈어! 별 22개 모았어, 칭찬 3개 받았어",
    "hasPrevious": true
  }
}
```

처리: 미완료 수는 응답에 넣지 않는다. 완료 0개인 주는 headline "이번 주는 쉬어 가는 주였어. 다음 주에 같이 해 보자". 가족 생성 이전 주는 400.

### 11. 칭찬·알림

#### API-069~071. 칭찬 한마디

| 항목 | API-069 작성 | API-070 수정 | API-071 삭제 |
|------|--------------|--------------|--------------|
| Method / URL | POST `/api/cheers` | PATCH `/api/cheers/{id}` | DELETE `/api/cheers/{id}` |
| Request | `targetType`: `HOMEWORK` / `DAY`, `homeworkId`(HOMEWORK일 때), `date`(DAY일 때), `message`(1~100자) | `message` | - |
| 처리 | 저장 + 아이 알림 | 작성자만 | 작성자만. 아이 화면에서도 사라짐 |
| Response | `201 { "data": { "cheer": { "id", "targetType", "homeworkId", "date", "message", "author": { "id", "name" }, "createdAt" } } }` | `200 { "data": { "cheer": {...} } }` | `204` |
| 에러 | 400 VALIDATION_ERROR, 404(숙제 없음) | 403 FORBIDDEN(작성자 아님), 404 | 403, 404 |

#### API-072. 알림 목록 / API-073. 읽음 처리

| 항목 | API-072 | API-073 |
|------|---------|---------|
| Method / URL | GET `/api/notifications?cursor=&limit=` | POST `/api/notifications/read` |
| Request | - | `ids`(string[]) 또는 `all: true` |
| 처리 | 세션 역할에 맞는 알림만 (보호자는 본인 수신분, 아이는 아이 수신분). 90일 지난 알림 제외 | 읽음 처리. 보호자 알림은 보호자별로 관리 |
| Response | 아래 | `200 { "data": { "unread": 0 } }` |

```json
{
  "status": "success",
  "data": {
    "items": [
      { "id": "uuid", "type": "EXCHANGE_REQUESTED", "text": "민지가 '게임 30분'을 신청했어요.", "link": "/parent/rewards", "read": false, "createdAt": "..." }
    ],
    "unread": 2,
    "nextCursor": null
  }
}
```

**알림 type**

| type | 수신 | 발생 API |
|------|------|----------|
| CHECK_CHANGED | 아이 | API-038 |
| CHEER | 아이 | API-069 |
| POINTS_GIFT | 아이 | API-046 (PLUS, showToChild) |
| BONUS_RESULT | 아이·보호자 | 판정(공통 동작 1), API-051, 052(PAY) |
| EXCHANGE_REQUESTED / EXCHANGE_CANCELED_BY_CHILD | 보호자 | API-059, 060 |
| EXCHANGE_APPROVED / REJECTED / DELIVERED / REFUNDED | 아이 | API-062~065 |
| GUARDIAN_JOINED | 보호자 | API-023 |
| PIN_LOCKED | 보호자 | API-007 |

---

## 기능-API 추적표

| 기능 ID | API-ID |
|---------|--------|
| F-001 | API-001 |
| F-002 | API-002, 003 |
| F-003 (P1) | API-005, 006 |
| F-004 | API-009, 010, 011 |
| F-005 | API-012, 013, 014 |
| F-006 | API-007, 008, 015 |
| F-007 | API-004 + 전 API 공통 미들웨어 |
| F-008 | API-019, 020, 021 |
| F-009 | API-022, 023 |
| F-010 | API-016, 017, 018 |
| F-011 | API-024 (+ 변경 API 공통 동작 3) |
| F-012 | API-025, 026, 027 |
| F-013 | API-029, 030, 031 |
| F-014 | API-032, 033, 034 |
| F-015 | API-028 |
| F-016 | API-035 |
| F-017 | API-036, 037 |
| F-018 (P1) | API-030 (dueDate), API-074 |
| F-019 | API-040 |
| F-020 | API-041 |
| F-021 | API-041 응답(praise, milestone) + 프론트엔드 |
| F-022 | API-028, 038, 039 |
| F-023 (P1) | API-043 |
| F-024 (P1) | API-042 |
| F-025 | 내부 엔진 (포인트 변경 API 전체) |
| F-026 | API-044 (+ 039, 040, 058 응답) |
| F-027 | API-046 |
| F-028 | API-047, 048 |
| F-029 | API-049 (+ 039, 040, 041 응답) |
| F-030 | 공통 동작 1, API-053 (선택) |
| F-031 | API-050, 051, 052 |
| F-032 | API-054~057 |
| F-033 | API-058, 059 |
| F-034 | API-061, 062, 063, 064 |
| F-035 (P1) | API-060 |
| F-036 | API-065 |
| F-037 | API-045, 050, 066 |
| F-038 | API-067 |
| F-039 | API-068 |
| F-040 | API-069, 070, 071 |
| F-041 | API-072, 073 |
| F-042 | 아이 API의 kidMessage·praise·greeting·headline |
| F-043 (P1) | 없음 (매니페스트·서비스 워커) |
| F-044~048 (P2) | 착수 시 추가 |

---

## 다음 단계

| 산출물 | 이 문서에서 넘기는 내용 |
|--------|--------------------------|
| 데이터베이스설계서 (#12) | 공통 데이터 모델의 필드·상태값, 고유 제약(보너스 판정 가족+기간, 원장 연결 대상+유형), 기기 토큰 해시, 세션 버전 |
| 시스템정의서 (#11) | 인증 토큰 3종과 쿠키 정책, 원장 엔진 위치(DB 함수 vs 서버 모듈), API-053 Cron 사용 여부, 메일 발송 수단, 이미지 업로드 방식 |
| 화면설계서 (#9) | 화면별 호출 API(API-039, 040 등 요약 API), kidMessage·greeting 문구 목록 |
| 테스트시나리오 (#15) | 에러 코드별 TC, 동시성(API-041 중복 체크, API-062 동시 승인), 권한·가족 격리(404), 아이 응답에 debt 미포함 |
