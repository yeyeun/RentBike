import "server-only";

import { createClient } from "@supabase/supabase-js";
import { cacheLife } from "next/cache";

/** 지도에 표시할 대여소 하나의 최신 상태. */
export interface StationStatus {
  id: string;
  name: string;
  lat: number;
  lng: number;
  rackTotal: number;
  bikesAvailable: number;
}

export interface LatestStations {
  /** 가장 최근 수집 시각 (ISO 8601). 수집된 데이터가 없으면 null. */
  collectedAt: string | null;
  stations: StationStatus[];
}

interface SnapshotRow {
  bikes_available: number;
  stations: {
    id: string;
    name: string;
    lat: number;
    lng: number;
    rack_total: number;
  };
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`환경변수 ${name} 가 설정되지 않았습니다.`);
  return value;
}

/** 가장 최근에 수집한 대여소별 남은 자전거 수. 1분마다 다시 읽는다. */
export async function getLatestStations(): Promise<LatestStations> {
  "use cache";
  cacheLife("minutes");

  const supabase = createClient(
    requireEnv("SUPABASE_URL"),
    requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false } },
  );

  const latest = await supabase
    .from("snapshots")
    .select("collected_at")
    .order("collected_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest.error) throw new Error(`수집 시각 조회 실패: ${latest.error.message}`);
  if (!latest.data) return { collectedAt: null, stations: [] };

  const collectedAt = latest.data.collected_at as string;

  // Supabase는 한 번에 최대 1000행을 돌려주므로 나눠 읽는다.
  const PAGE_SIZE = 1000;
  const rows: SnapshotRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("snapshots")
      .select("bikes_available, stations!inner(id, name, lat, lng, rack_total)")
      .eq("collected_at", collectedAt)
      .order("station_id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`대여소 현황 조회 실패: ${error.message}`);

    rows.push(...(data as unknown as SnapshotRow[]));
    if (data.length < PAGE_SIZE) break;
  }

  return {
    collectedAt,
    stations: rows
      .map(({ bikes_available, stations }) => ({
        id: stations.id,
        name: stations.name,
        lat: stations.lat,
        lng: stations.lng,
        rackTotal: stations.rack_total,
        bikesAvailable: bikes_available,
      }))
      // 좌표가 비어 있는 대여소(0,0)는 지도에 찍지 않는다.
      .filter((s) => s.lat !== 0 && s.lng !== 0),
  };
}
