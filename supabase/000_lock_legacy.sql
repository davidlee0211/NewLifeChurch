-- 기존 테이블 잠그기: RLS를 켜고, 브라우저용 키(anon, authenticated)의 권한을 회수한다.
-- 예전의 "Allow all" 정책이 남아 있어 RLS만으로는 막히지 않기 때문. 앱은 서버(service_role)로만 접근한다.
begin;
do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', r.tablename);
    execute format('revoke all on public.%I from anon, authenticated', r.tablename);
  end loop;
  for r in select viewname from pg_views where schemaname = 'public' loop
    execute format('revoke all on public.%I from anon, authenticated', r.viewname);
  end loop;
end $$;
commit;

-- 사진 저장소: 누구나 올리고 지울 수 있던 규칙 삭제. 업로드는 서버가 발급한 서명 주소로만 한다.
begin;
drop policy if exists "qt-submissions insert" on storage.objects;
drop policy if exists "qt-submissions delete" on storage.objects;
drop policy if exists "qt-topics insert" on storage.objects;
drop policy if exists "qt-topics delete" on storage.objects;
commit;

-- 사진 목록 조회 규칙 삭제. 버킷이 공개라서 사진 주소로 보는 것은 그대로 된다.
begin;
drop policy if exists "qt-submissions select" on storage.objects;
drop policy if exists "qt-topics select" on storage.objects;
commit;
