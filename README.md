# Todo App

## 🔗 배포 URL

**https://for-render-todo-gd68.onrender.com**

Render 무료 플랜으로 운영합니다. 15분 이상 접속이 없으면 슬립 상태로 전환되며, 첫 접속 시 30초 정도 대기 후 로드됩니다.

## 사용법

1. 위 URL에 접속합니다.
2. **Google로 로그인** 버튼을 눌러 Google 계정으로 로그인합니다. 이메일/비밀번호 로그인도 지원합니다.
3. 상단 입력창에 할 일 제목을 입력하고 Enter를 누르면 TODAY 목록에 추가됩니다.
4. 할 일을 클릭하면 메모·하위 항목·날짜·카테고리·태그를 편집할 수 있습니다.
5. 날짜를 지정하면 **일간 / 주간 / 월간** 달력에서 확인할 수 있습니다.
6. 왼쪽 사이드바에서 뷰 전환, 카테고리 관리, 아이젠하워 매트릭스를 사용할 수 있습니다.
7. 로그아웃은 우측 상단 계정 아이콘에서 합니다. 로그인 세션은 7일간 유지됩니다.

> **데이터 격리**: Google 계정별로 본인의 할 일만 보이며, 다른 사용자의 데이터는 접근 자체가 차단됩니다.

---

## 앱 소개

날짜가 정해지지 않은 일은 **TODO**에 모아 두고, 날짜를 정하면 **일간·주간·월간** 달력에서 관리하는 개인용 할 일 앱입니다. 할 일을 누르면 메모와 하위 항목을 편집할 수 있습니다. 반복 일정을 만들거나 아이젠하워 매트릭스에서 중요도와 긴급도에 따라 우선순위를 정할 수 있습니다.

Google 계정으로 로그인하면 본인의 할 일만 보입니다. 화면과 서버는 내 컴퓨터에서 실행하고, 데이터는 Supabase에 저장합니다. 
[한 장으로 보는 제품 요구사항](PRD.md)

## 화면 캡처

각 사진의 **위쪽은 전환 전 SQLite 버전**, **아래쪽은 현재 Supabase 버전**입니다. 두 앱의 일간 화면을 한 페이지에 띄우고, 비교를 위해 각 화면 위에 서버 시작 시각과 프로세스 번호(PID)를 표시했습니다.

### 1. 할 일 두 개 등록

두 앱에 ‘보고서 초안 검토’와 ‘회의 자료 정리’를 등록했습니다.

![SQLite와 Supabase의 일간 목록에 미완료 할 일 두 개가 표시된 화면](screenshots/01-created.jpg)

### 2. 앱을 껐다 켠 뒤 목록 확인

웹 서버와 API 서버를 모두 종료하고 다시 실행했습니다. 양쪽 모두 서버 PID가 바뀌었고 두 할 일의 제목, 시간, 태그가 그대로 남았습니다.

![첫 재시작 후 SQLite와 Supabase에서 같은 할 일 두 개를 다시 불러온 화면](screenshots/02-restarted.jpg)

### 3. 제목 수정과 완료

‘보고서 초안 검토’를 ‘보고서 최종 검토’로 수정하고 완료했습니다. 체크와 취소선이 표시되고 완료한 항목이 목록 아래로 이동했습니다.

![두 버전에서 보고서 최종 검토에 체크와 취소선이 표시된 화면](screenshots/03-completed.jpg)

### 4. 삭제 후 다시 실행

‘회의 자료 정리’를 삭제하고 두 앱을 다시 껐다 켰습니다. 두 목록 모두 ‘보고서 최종 검토’ 한 건만 완료 상태로 남았습니다.

![두 번째 재시작 뒤 삭제한 항목은 사라지고 완료한 한 건만 남은 화면](screenshots/04-deleted.jpg)

## 확인 기록

2026년 12월 16일 오전 8시 4분부터 8시 7분까지 한국 시간 기준으로 확인했습니다. 테스트용 계정으로 각 버전의 API에서 할 일을 변경하고 브라우저에서 결과를 확인했습니다.

| 항목 | 확인 결과 |
| --- | --- |
| 로컬 SQLite | 전환 전 코드와 별도 DB 파일로 검증했습니다. 첫 재시작 후 같은 ID 2건을 조회했고, 두 번째 재시작 후에는 완료한 1건만 남았습니다. |
| 클라우드 Supabase | 재시작마다 같은 계정으로 다시 로그인했습니다. 처음 저장한 2건이 유지됐고, 수정·완료·삭제 후 재시작해도 완료한 1건만 남았습니다. |
| 클라우드 전환 | SQLite 연결을 끊고 서울 리전의 무료 Supabase PostgreSQL로 전환했습니다. 현재 앱은 기존 `todo.db`를 읽거나 갱신하지 않습니다. |
| 행 수준 보안(RLS) | 계정 B에서 A의 할 일 조회는 0건, 수정·완료·삭제는 HTTP 404였습니다. 다른 소유자 ID로 추가하거나 소유권을 넘기는 요청은 DB가 오류 코드 `42501`로 거부했습니다. |

[재시작 시각·프로세스 번호·API 응답 기록](screenshots/persistence.txt) · [RLS 테스트 결과](screenshots/rls.txt) · [두 계정으로 실행한 테스트 코드](backend/test/live.js) · [RLS 정책](backend/src/db/schema.sql)


## REST API

전체 명세는 [docs/api.md](docs/api.md)를 참고하세요.

| 그룹 | 엔드포인트 |
|---|---|
| 인증 | `POST /api/auth/email` · `GET /api/auth/google` · `GET /api/auth/me` · `POST /api/auth/logout` |
| 할 일 | `GET /api/todos` · `POST /api/todos` · `PUT /api/todos/:id` · `PATCH /api/todos/:id/toggle` · `PATCH /api/todos/reorder` · `DELETE /api/todos/:id` |
| 카테고리 | `GET /api/categories` · `POST /api/categories` · `PUT /api/categories/:id` · `DELETE /api/categories/:id` |
| 태그 | `GET /api/tags` · `POST /api/tags` · `PUT /api/tags/:id` · `DELETE /api/tags/:id` |

인증은 HttpOnly 세션 쿠키(`todo.sid`) 방식입니다. 로그인 후 쿠키가 자동으로 발급됩니다.

## CLI

동일한 Supabase 데이터베이스를 웹 UI 없이 터미널에서 직접 조작합니다.

별도 환경변수 설정 없이 웹 앱과 동일한 `backend/.env`를 그대로 사용합니다.
토큰은 `~/.todo-cli/session.json`에 캐싱되며 access token 만료 시 refresh token으로 자동 갱신합니다.

> Google OAuth 계정은 Supabase Dashboard → Authentication → Users에서 비밀번호를 설정해야 로그인할 수 있습니다.

**사용법:**
```powershell
# 최초 1회 로그인 (이후 자동 갱신)
npm run cli --prefix backend -- login

# 미완료 목록
npm run cli --prefix backend -- list

# 할 일 추가
npm run cli --prefix backend -- add "보고서 작성"

# 완료 처리
npm run cli --prefix backend -- done 42

# 오늘 완료한 작업 조회
npm run cli --prefix backend -- summary

# 기한 지난 미완료 일정 일괄 완료
npm run cli --prefix backend -- past-done

# 로그아웃
npm run cli --prefix backend -- logout
```

## 로컬 실행

Node.js 24에서 검증했습니다. 프로젝트 루트에서 터미널 두 개를 사용합니다. 이미 설치된 환경에서는 `npm ci`를 생략합니다.

```powershell
npm ci --prefix backend
npm run dev --prefix backend
```

```powershell
npm ci --prefix frontend
npm run dev --prefix frontend
```

[Todo 앱](http://localhost:5173)에서 Google로 로그인합니다. 이미 Supabase에 이메일과 비밀번호가 등록된 계정도 사용할 수 있습니다. 로그인 세션은 로컬 서버 메모리에 있으므로 서버 재시작 후에는 다시 로그인합니다. 저장한 할 일은 유지됩니다.

## 새 프로젝트에 설치할 때

현재 프로젝트에는 설정과 스키마 적용이 끝났습니다. 다른 프로젝트에서만 아래 설정을 준비합니다.

1. Supabase에서 Free 프로젝트를 만들고 Authentication → Sign In / Providers에서 Google을 켭니다. Google Cloud의 승인된 리디렉션 URI에는 Supabase가 표시하는 `https://<project-ref>.supabase.co/auth/v1/callback`을 등록합니다. Google Client ID와 Client Secret은 Supabase의 Google 설정에 입력합니다.
2. Authentication → URL Configuration에서 Site URL을 `http://localhost:3000`으로 지정합니다. Express가 이 주소에서 PKCE 코드를 교환한 후 `http://localhost:5173`으로 돌려보냅니다. 쿠키가 일치하도록 두 서버 모두 localhost를 사용합니다.
3. `backend/.env.example`을 `backend/.env`로 복사하고 `SESSION_SECRET`에 충분히 긴 무작위 값, `SUPABASE_URL`에 프로젝트 URL, `SUPABASE_PUBLISHABLE_KEY`에 publishable 키를 설정합니다. 프론트엔드 환경 변수에는 키를 두지 않습니다.
4. 스키마 설치에만 Connect → Session pooler의 PostgreSQL 연결 문자열을 `DATABASE_URL`에 입력합니다. 비밀번호의 특수 문자는 URL 인코딩합니다. [Supabase 인증서 안내](https://supabase.com/docs/guides/platform/ssl-enforcement)에 따라 내려받은 CA 파일을 `DATABASE_CA_FILE`에 지정합니다. 경로는 backend 폴더 기준입니다.
5. 빈 개발 프로젝트에서 `npm run db:migrate --prefix backend`를 한 번 실행합니다. 스키마는 `backend/src/db/schema.sql`에 있습니다. 앱 실행에는 PostgreSQL 관리자 연결 정보가 필요하지 않습니다.

## 데이터 격리

React 화면은 Express의 `/api`만 호출합니다. 백엔드는 `backend/.env`에서 읽은 publishable 키와 Supabase Auth로 로그인한 사용자의 JWT로 Data API를 호출합니다. 할 일 조회와 변경에 RLS를 우회하는 `service_role` 키를 사용하지 않습니다.

할 일, 태그, 카테고리, 반복 규칙과 태그 연결 모두 `user_id`의 기본값이 `auth.uid()`입니다. RLS의 `USING`과 `WITH CHECK`가 기존 행과 변경 후 행의 소유자를 검사합니다. 복합 외래 키로 사용자 간 연결을 막고, 여러 행을 바꾸는 함수에도 `SECURITY INVOKER`를 적용합니다. 비로그인 역할에는 앱 테이블 접근과 변경 함수 실행 권한이 없습니다. [Supabase RLS 문서](https://supabase.com/docs/guides/database/postgres/row-level-security)에서 정책의 동작을 확인할 수 있습니다.

## 테스트

```powershell
npm test --prefix backend
npm test --prefix frontend
npm run build --prefix frontend
```

실제 개발 DB의 통합 테스트는 실행 중인 백엔드와 같은 환경에서 `npm run test:live --prefix backend`로 실행합니다. 이 테스트는 임시 인증 계정 2개만 SQL로 준비하고 정리합니다. 할 일 작업은 사용자 세션으로 수행하고, 다른 사용자에 대한 조회·수정·삭제, 소유권 위조, 계층 순환, 반복 일정 변경도 검사합니다. 로컬 테스트와 빌드는 실데이터를 변경하지 않습니다.

### SQL 인젝션 방어 점검 범위

- [백엔드 코드](backend/src/routes/todos.js)와 [DB 함수](backend/src/db/schema.sql)를 확인했습니다. 할 일 추가·수정은 고정된 함수에 JSON 인수를 전달하고, 함수 안에서는 미리 작성한 SQL이 제목과 메모를 값으로 읽습니다. [PostgreSQL의 쿼리 매개변수 처리 방식](https://www.postgresql.org/docs/current/plpgsql-statements.html#PLPGSQL-STATEMENTS-SQL-NORESULT)을 기준으로 확인했습니다. 검색어는 백엔드에서 문자열로 비교합니다.
- [로컬 테스트](backend/test/sql-input.test.js)는 Supabase의 응답을 모의 처리합니다. 실제 Express 라우터와 SDK를 거쳐 생성된 요청에서 제목·메모·태그·카테고리가 JSON 값으로 전달되는지, 검색어를 바꿔도 DB 요청이 같은지, 잘못된 ID와 날짜가 DB 호출 전에 거부되는지 확인했습니다.
- [Supabase 통합 테스트](backend/test/live.js)에서는 임시 계정으로 `O'Brien 원고 검토`를 등록하고 제목과 메모를 수정했습니다. 다시 조회한 값이 일치했고 `100%_완료` 검색에 해당 항목만 표시됐습니다. 테스트 항목을 삭제한 뒤 나머지 목록이 검사 전과 같은지 확인했습니다.

점검 범위는 위 경로의 코드 검토와 정상 입력에 대한 회귀 테스트입니다. 실제 서비스에 대한 공격 테스트는 수행하지 않았으며, 점검 범위 밖의 취약점까지 배제할 수는 없습니다.

## 동작 기준

- 일간에는 선택한 날짜만 표시합니다. 이전 날짜를 탐색하거나 월간의 더 보기를 누르면 해당 일간 목록을 확인할 수 있습니다.
- 날짜 없는 항목에 날짜를 지정하면 일간으로 이동합니다. 제목을 누르면 메모와 하위 할 일을 관리하는 상세 화면이 열립니다.
- 검색과 태그 필터는 현재 보기에 적용합니다. 상위 항목이 필터에서 제외돼도 일치하는 하위 항목은 남습니다.
- 같은 브라우저의 여러 탭은 로그인 세션을 공유합니다. 계정이 바뀌면 이전 탭은 활성화할 때 계정을 다시 확인합니다. 화면에 표시된 계정과 서버 세션이 다르면 요청이 거부되고 목록을 다시 불러옵니다.
- 반복 일정은 종료일이 없으면 90회, 종료일을 지정하면 한 번에 최대 1,000회 생성합니다. 수정 범위는 해당 회차, 선택일 이후, 전체입니다. 삭제는 선택한 항목과 그 하위 항목에만 적용됩니다.

## 직접 확인
1. 성공적으로 SUPABASE 로 수정되었습니다.
   로그인을 google auth 로 진행하였고 local 로 할 때와 비교하여 필요한 정보를 수정 후 작동하도록 하였습니다.
2. 2계의 구글 계정을 사용하여 확인하였습니다.
3. Table editor 에서todos table의 column 중 user_id 가 다른 2계의 계정으로 입력한 내용이 확인되었습니다.
4. A계정에서는 B 내용이 보이지 않고, B 계정에서는 A 계정의 내용이 보이지 않는 것을 확인했습니다.
5. sql injection 테스트 진행하였고 문제 없었습니다. (codex 진행)
6. 토큰이 모잘라서
   1) 기초 작업 및 1차 수정, 마지막 git 생성 및 push > claude code
   2) 나머지 수정, 테스트, supabase 이동, 결과물 생성, sql injection 확인 > codex
   이렇게 진행되었습니다.
7. 테스트 완료 후 git 에 .env, sqlite 파일, 인증서, 'node_modules', 'dist'가 포함되지 않은 것 확인하였습니다.
