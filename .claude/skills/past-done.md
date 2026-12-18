---
name: past-done
description: 기한이 지난 미완료 할 일을 모두 완료 처리합니다. CLI 로그인이 되어 있어야 합니다.
---

# past-done

기한이 지난(오늘 이전 날짜) 미완료 할 일을 모두 한 번에 완료 처리합니다.

## 실행

프로젝트 루트에서 아래 명령을 실행하세요.

```powershell
npm run cli --prefix backend -- past-done
```

## 사전 조건

CLI에 로그인되어 있어야 합니다. 로그인되어 있지 않으면 아래를 먼저 실행하세요.

```powershell
npm run cli --prefix backend -- login
```

이메일/비밀번호를 입력하면 `~/.todo-cli/session.json`에 토큰이 저장됩니다.
access token이 만료됐을 경우 refresh token으로 자동 갱신합니다.

## 처리 대상

- `due_date`가 오늘(실행 날짜) 이전인 항목
- `is_completed = false`인 항목
- 날짜 없는 할 일(`due_date IS NULL`)은 제외

## 실행 흐름

1. 위 명령을 `Bash` 도구로 실행합니다.
2. 출력 결과를 사용자에게 그대로 보여줍니다.
3. 완료 처리된 항목이 없으면 "지나간 미완료 일정이 없습니다."가 출력됩니다.
