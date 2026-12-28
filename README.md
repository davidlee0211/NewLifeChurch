# 빛의 왕국 원정대

주일학교 성장 RPG. 아이는 QT와 암송 퀘스트를 보내고, 부모님은 빛 친구가 되어 승인과 응원을 보내고, 주일에는 다 함께 퀴즈와 보스전을 합니다.

## 구조

- `src/game` 그림(art.js), 효과(fx.js), 소리(sound.js), 규칙(rules.ts). 규칙은 화면과 서버가 함께 씁니다.
- `src/server` 서버 전용. 역할별 동작(auth, kid, parent, teacher, super)과 세션.
- `src/app/api/[role]/[action]` 모든 API의 입구.
- `supabase` DB 스키마. 새 테이블은 `lk_`로 시작하고, RLS가 켜져 있어 서버만 접근합니다.

## 실행

`.env.local`에 `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`(32자 이상), `SUPER_ADMIN_CHURCH_CODE`, `SUPER_ADMIN_LOGIN_CODE`가 필요합니다. 성서유니온 어린이 매일성경을 쓰도록 허락받은 교회는 `SU_CHURCHES`에 교회 코드를 쉼표로 적습니다 (`*`는 모든 교회).

```
npm install
npm run dev
npm test
```

예전 버전은 git 태그 `v1-final`에 있습니다.
