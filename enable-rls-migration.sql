-- ============================================
-- 보안 마이그레이션: 모든 public 테이블 RLS 활성화
-- ============================================
-- ⚠️ 실행 순서
--   1) Vercel에 SUPABASE_SERVICE_ROLE_KEY, SESSION_SECRET (+ SUPER_ADMIN_*) 환경변수 추가
--   2) 새 코드(서버 API 방식) 배포 완료 & 로그인 동작 확인
--   3) 그 다음에 이 SQL을 Supabase SQL Editor에서 실행
-- 순서를 바꾸면(먼저 SQL 실행) 기존 배포된 앱이 즉시 동작하지 않음.
--
-- 정책(policy)은 일부러 하나도 만들지 않는다.
--   → anon/authenticated 키로는 어떤 행도 읽기/쓰기 불가
--   → 서버의 service_role 키는 RLS를 우회하므로 앱은 정상 동작
-- ============================================

-- 1. public 스키마의 모든 테이블에 RLS 활성화 (앞으로 만들 테이블은 각 마이그레이션에서 ENABLE 할 것)
DO $$
DECLARE
  t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;

-- 2. 혹시 예전에 만들어 둔 허용 정책이 있다면 확인 (있으면 결과에 나옴 → 필요 없으면 DROP POLICY)
SELECT schemaname, tablename, policyname, roles, cmd
FROM pg_policies
WHERE schemaname = 'public';

-- 3. 확인: rowsecurity 가 모두 true 여야 함
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- ============================================
-- (선택) 스토리지 업로드 정책 정리
-- 이제 업로드는 서버가 발급한 서명 URL로만 하므로, anon 업로드 허용 정책은 필요 없음.
-- 아래로 현재 정책을 확인한 뒤, anon/public 에 INSERT/UPDATE/DELETE 를 허용하는 정책이 있으면 삭제.
-- (버킷이 public 이면 이미지 보기는 정책 없이도 계속 됨)
-- ============================================
-- SELECT policyname, roles, cmd, qual, with_check
-- FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects';
--
-- 예시: DROP POLICY "정책이름" ON storage.objects;
