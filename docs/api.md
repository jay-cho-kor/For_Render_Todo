# Todo App — REST API 명세

## 개요

| 항목 | 내용 |
|---|---|
| Base URL (로컬) | `http://localhost:3000` |
| Base URL (Render) | `https://for-render-todo-gd68.onrender.com` |
| 인증 | HttpOnly 세션 쿠키 (`todo.sid`) — 로그인 후 자동 발급 |
| 요청 형식 | `Content-Type: application/json` |
| 응답 형식 | JSON |

### 오류 응답

```json
{ "error": "오류 메시지" }
```

| 상태 코드 | 의미 |
|---|---|
| 400 | 잘못된 요청 (유효성 검사 실패) |
| 401 | 인증 필요 또는 세션 만료 |
| 403 | 접근 권한 없음 |
| 404 | 리소스 없음 |
| 409 | 로그인 계정 불일치 |

---

## 인증

### Google OAuth 로그인 시작
```
GET /api/auth/google
```
응답: Google 로그인 페이지로 리다이렉트. 성공 시 `FRONTEND_URL`로 돌아옴.

---

### 이메일/비밀번호 로그인
```
POST /api/auth/email
```
**요청 바디:**
```json
{ "email": "user@example.com", "password": "password" }
```
**응답 `200`:**
```json
{ "ok": true }
```

---

### 로그인한 사용자 조회
```
GET /api/auth/me
```
**응답 `200`:**
```json
{
  "id": "uuid",
  "email": "user@example.com",
  "name": "홍길동",
  "avatar_url": "https://..."
}
```
> `name`: Google 프로필 이름 또는 이메일 주소.

---

### 로그아웃
```
POST /api/auth/logout
```
**응답 `200`:**
```json
{ "ok": true }
```

---

## 할 일 (Todos)

### 목록 조회
```
GET /api/todos
```
**쿼리 파라미터 (모두 선택):**

| 파라미터 | 타입 | 설명 |
|---|---|---|
| `date` | `YYYY-MM-DD` | 특정 날짜의 할 일 |
| `week_start` | `YYYY-MM-DD` | 주간 범위 시작 (`week_end`와 함께 사용) |
| `week_end` | `YYYY-MM-DD` | 주간 범위 끝 |
| `month` | `YYYY-MM` | 특정 월의 할 일 |
| `dateless` | `true` | 날짜 없는 할 일만 |
| `category_id` | 숫자 | 카테고리 필터 |
| `quadrant` | `1`–`4` | 아이젠하워 사분면 필터 |
| `search` | 문자열 | 제목·메모·태그 키워드 검색 |

파라미터 없이 호출하면 전체 목록 반환.

**응답 `200`:** 할 일 객체 배열

```json
[
  {
    "id": 1,
    "title": "보고서 작성",
    "notes": null,
    "is_completed": false,
    "completed_at": null,
    "due_date": "2026-12-18",
    "start_time": "09:00",
    "duration_minutes": 60,
    "is_dateless": false,
    "eisenhower_quadrant": 1,
    "parent_id": null,
    "category_id": 2,
    "category_name": "업무",
    "category_color": "#6366f1",
    "position": 1.0,
    "is_collapsed": true,
    "recurrence_rule_id": null,
    "created_at": "2026-12-16T10:00:00Z",
    "updated_at": "2026-12-16T10:00:00Z",
    "tags": [{ "id": 1, "name": "중요", "color": "#ef4444" }]
  }
]
```

---

### 할 일 생성
```
POST /api/todos
```
**요청 바디:**
```json
{
  "title": "보고서 작성",
  "notes": "1분기 실적 포함",
  "due_date": "2026-12-18",
  "start_time": "09:00",
  "duration_minutes": 60,
  "category_id": 2,
  "parent_id": null,
  "eisenhower_quadrant": 1,
  "tag_ids": [1, 2],
  "is_dateless": false,
  "recurrence": {
    "frequency": "weekly",
    "interval_count": 1,
    "end_date": "2027-03-31",
    "max_occurrences": 14
  }
}
```
> `title`만 필수. `is_dateless: true`로 설정하면 `due_date` 무시.  
> `recurrence`: 반복 설정 (선택). `frequency`는 `daily|weekly|monthly|yearly`.

**응답 `201`:** 생성된 할 일 객체 (위 형식과 동일)

---

### 할 일 수정
```
PUT /api/todos/:id
```
**요청 바디:** (변경할 필드만 포함)
```json
{
  "title": "수정된 제목",
  "due_date": "2026-12-20",
  "recurrence_scope": "this"
}
```
> `recurrence_scope`: `this`(이 항목만) | `future`(이후 전체) | `all`(시리즈 전체). 기본값 `this`.

**응답 `200`:** 수정된 할 일 객체

---

### 완료 상태 토글
```
PATCH /api/todos/:id/toggle
```
**응답 `200`:**
```json
{ "is_completed": true, "completed_at": "2026-12-18T09:30:00Z" }
```

---

### 순서 변경
```
PATCH /api/todos/reorder
```
**요청 바디:**
```json
{
  "items": [
    { "id": 1, "position": 1.0, "parent_id": null },
    { "id": 2, "position": 2.0, "parent_id": null }
  ]
}
```
**응답 `200`:** `{ "ok": true }`

---

### 할 일 삭제
```
DELETE /api/todos/:id
```
**응답 `200`:** `{ "ok": true }`

---

## 카테고리 (Categories)

### 목록 조회
```
GET /api/categories
```
**응답 `200`:**
```json
[{ "id": 1, "name": "업무", "color": "#6366f1", "icon": null, "position": 1.0 }]
```

### 생성
```
POST /api/categories
```
```json
{ "name": "업무", "color": "#6366f1", "icon": null }
```
**응답 `201`:** 생성된 카테고리 객체

### 수정
```
PUT /api/categories/:id
```
```json
{ "name": "개인", "color": "#ec4899" }
```
**응답 `200`:** 수정된 카테고리 객체

### 삭제
```
DELETE /api/categories/:id
```
소속 할 일의 `category_id`는 `null`로 초기화됩니다.  
**응답 `200`:** `{ "ok": true }`

---

## 태그 (Tags)

카테고리와 동일한 패턴. 엔드포인트: `/api/tags`

```json
{ "name": "중요", "color": "#ef4444" }
```

---

## 기타

### 헬스 체크
```
GET /api/health
```
**응답 `200`:** `{ "ok": true, "database": "supabase" }`
