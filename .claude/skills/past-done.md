---
name: past-done
description: 기한이 지난 미완료 할 일을 모두 완료 처리합니다. backend/.env에 SUPABASE_SERVICE_KEY와 CLI_USER_ID가 필요합니다.
---

# past-done

기한이 지난(오늘 이전 날짜) 미완료 할 일을 모두 한 번에 완료 처리합니다.

## 실행

프로젝트 루트에서 아래 명령을 실행하세요.

```powershell
cd backend && node cli/todo.js past-done
```

## 사전 조건 확인

`backend/.env`에 다음 항목이 설정되어 있어야 합니다:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_KEY` — Supabase Dashboard → Settings → API → `service_role` 키
- `CLI_USER_ID` — Supabase Dashboard → Authentication → Users에서 본인 UUID 복사

## 처리 대상

- `due_date`가 오늘(실행 날짜) 이전인 항목
- `is_completed = false`인 항목
- `due_date`가 없는 항목(날짜 없는 할 일)은 제외

## 실행 흐름

1. 위 명령을 `Bash` 도구로 실행합니다.
2. 출력 결과를 사용자에게 그대로 보여줍니다.
3. 완료 처리된 항목이 없으면 "지나간 미완료 일정이 없습니다."가 출력됩니다.
