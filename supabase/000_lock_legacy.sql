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
