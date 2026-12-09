-- Supabase가 15분마다 GitHub Actions의 collect 워크플로를 실행시킨다.
-- Supabase SQL Editor에서 실행한다.
-- 주의: 실제 토큰은 SQL Editor에서만 바꿔 넣고, 이 파일에는 저장하지 않는다.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 1) GitHub 토큰을 Vault에 저장 (한 번만 실행)
select vault.create_secret('여기에_GitHub_토큰', 'github_pat');

-- 2) 15분마다 워크플로 실행 요청
select cron.schedule(
  'trigger-collect',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://api.github.com/repos/yeyeun/RentBike/actions/workflows/collect.yml/dispatches',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'github_pat'),
      'Accept', 'application/vnd.github+json',
      'User-Agent', 'supabase-cron',
      'Content-Type', 'application/json'
    ),
    body := '{"ref":"master"}'::jsonb
  );
  $$
);

-- 확인: status_code가 204(또는 200)면 성공
-- select status_code, content, created from net._http_response order by created desc limit 5;

-- 중단할 때
-- select cron.unschedule('trigger-collect');
