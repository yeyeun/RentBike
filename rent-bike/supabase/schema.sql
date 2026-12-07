-- Supabase SQL Editor에서 실행한다.

create table if not exists stations (
  id         text primary key,          -- 대여소 번호 (예: 102). API stationName 앞 숫자와 같다
  name       text not null,
  lat        double precision not null,
  lng        double precision not null,
  rack_total integer not null,          -- 거치대 수
  district   text                       -- 자치구 (대여소 정보 파일로 채움)
);

create table if not exists snapshots (
  collected_at    timestamptz not null, -- API 응답 기준 수집 시각
  station_id      text not null references stations (id),
  bikes_available integer not null,     -- 남은 자전거 수
  primary key (collected_at, station_id)
);

-- 대여소별 시간대 조회(8일차 집계)용
create index if not exists snapshots_station_time_idx
  on snapshots (station_id, collected_at desc);

-- 수집 스크립트(service_role 키)가 두 테이블에 읽고 쓸 수 있게 한다.
-- 최근 Supabase는 SQL로 만든 테이블에 권한을 자동으로 주지 않을 수 있다.
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.stations, public.snapshots to service_role;
