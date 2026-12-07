/**
 * 따릉이 실시간 대여정보 수집 스크립트
 *
 * 서울 열린데이터광장 bikeList API를 호출해, 대상 자치구 대여소의
 * 현재 남은 자전거 수를 Supabase `snapshots`에 저장한다.
 * 대여소 정보(`stations`)는 `npm run seed:stations`로 미리 적재해 둔다.
 *
 * 실행: npm run collect
 * 필요한 환경변수: SEOUL_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type Supabase = SupabaseClient;

// ---------- 설정 ----------

/** 수집 대상 자치구. `stations.district` 값과 정확히 같아야 한다. */
const TARGET_DISTRICTS = ["동작구", "강남구", "서초구"];

const PAGE_SIZE = 1000; // API가 한 번에 허용하는 최대 건수
const MAX_PAGES = 10; // 무한 루프 방지용 상한
const INSERT_CHUNK = 500;

// ---------- 타입 ----------

/** bikeList 응답의 row 하나. 숫자도 문자열로 내려온다. */
interface BikeListRow {
  stationId: string;
  stationName: string; // 예: "102. 망원역 1번출구 앞"
  rackTotCnt: string;
  parkingBikeTotCnt: string;
  shared: string;
  stationLatitude: string;
  stationLongitude: string;
}

interface BikeListResponse {
  rentBikeStatus?: {
    RESULT: { CODE: string; MESSAGE: string };
    row?: BikeListRow[];
  };
  RESULT?: { CODE: string; MESSAGE: string };
}

interface Snapshot {
  collected_at: string;
  station_id: string;
  bikes_available: number;
}

// ---------- 유틸 ----------

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`환경변수 ${name} 가 설정되지 않았습니다.`);
  }
  return value;
}

/** "102. 망원역 1번출구 앞" → "102". 형식이 다르면 null. */
function parseStationNumber(stationName: string): string | null {
  const match = /^\s*(\d+)\s*\./.exec(stationName);
  return match ? match[1] : null;
}

// ---------- API 호출 ----------

/**
 * 한 페이지를 가져온다. 더 이상 데이터가 없으면(INFO-200) null.
 * 수집 시각으로 쓸 응답 Date 헤더도 함께 반환한다.
 */
async function fetchPage(
  apiKey: string,
  start: number,
  end: number,
): Promise<{ rows: BikeListRow[]; serverTime: Date | null } | null> {
  const url = `http://openapi.seoul.go.kr:8088/${apiKey}/json/bikeList/${start}/${end}/`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`API 요청 실패: HTTP ${res.status}`);
  }

  const body = (await res.json()) as BikeListResponse;
  const code = body.rentBikeStatus?.RESULT.CODE ?? body.RESULT?.CODE;
  const message = body.rentBikeStatus?.RESULT.MESSAGE ?? body.RESULT?.MESSAGE;

  if (code === "INFO-200") return null; // 해당 범위에 데이터 없음 = 마지막 페이지 이후
  if (code !== "INFO-000") {
    throw new Error(`API 오류 ${code}: ${message}`);
  }

  const dateHeader = res.headers.get("date");
  return {
    rows: body.rentBikeStatus?.row ?? [],
    serverTime: dateHeader ? new Date(dateHeader) : null,
  };
}

/** 전체 대여소를 페이지 단위로 모두 가져온다. */
async function fetchAllRows(
  apiKey: string,
): Promise<{ rows: BikeListRow[]; serverTime: Date }> {
  const rows: BikeListRow[] = [];
  let serverTime: Date | null = null;

  for (let page = 0; page < MAX_PAGES; page++) {
    const start = page * PAGE_SIZE + 1;
    const result = await fetchPage(apiKey, start, start + PAGE_SIZE - 1);
    if (!result) break;

    rows.push(...result.rows);
    serverTime ??= result.serverTime;
    if (result.rows.length < PAGE_SIZE) break;
  }

  if (rows.length === 0) {
    throw new Error("API에서 대여소 데이터를 한 건도 받지 못했습니다.");
  }
  // 수집 시각은 API 응답 기준. 헤더가 없을 때만 로컬 시각으로 대체한다.
  return { rows, serverTime: serverTime ?? new Date() };
}

// ---------- DB ----------

/** 대상 자치구에 속한 대여소 번호 목록을 DB에서 읽는다. */
async function loadTargetStationIds(supabase: Supabase): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("stations")
    .select("id")
    .in("district", TARGET_DISTRICTS);
  if (error) throw new Error(`stations 조회 실패: ${error.message}`);

  const ids = new Set((data ?? []).map((r) => String(r.id)));
  if (ids.size === 0) {
    throw new Error(
      "대상 자치구의 대여소가 DB에 없습니다. `npm run seed:stations`를 먼저 실행했는지 확인하세요.",
    );
  }
  return ids;
}

async function saveSnapshots(supabase: Supabase, snapshots: Snapshot[]): Promise<void> {
  // 같은 시각·대여소가 다시 들어와도 중복 행이 생기지 않도록 한다.
  for (let i = 0; i < snapshots.length; i += INSERT_CHUNK) {
    const { error } = await supabase
      .from("snapshots")
      .upsert(snapshots.slice(i, i + INSERT_CHUNK), {
        onConflict: "collected_at,station_id",
        ignoreDuplicates: true,
      });
    if (error) throw new Error(`snapshots 저장 실패: ${error.message}`);
  }
}

// ---------- 변환 ----------

function buildSnapshots(
  rows: BikeListRow[],
  targetIds: Set<string>,
  collectedAt: Date,
): { snapshots: Snapshot[]; skipped: number; missing: number } {
  const snapshots: Snapshot[] = [];
  let skipped = 0;

  for (const row of rows) {
    const stationNumber = parseStationNumber(row.stationName);
    if (!stationNumber || !targetIds.has(stationNumber)) continue;

    const bikes = Number(row.parkingBikeTotCnt);
    // 대수가 숫자가 아닌 불량 데이터는 건너뛴다.
    if (!Number.isFinite(bikes)) {
      skipped++;
      continue;
    }

    snapshots.push({
      collected_at: collectedAt.toISOString(),
      station_id: stationNumber,
      bikes_available: bikes,
    });
  }

  // DB에는 있는데 API 응답에 없는 대여소(폐쇄·번호 변경 등)의 수
  const seen = new Set(snapshots.map((s) => s.station_id));
  const missing = [...targetIds].filter((id) => !seen.has(id)).length - skipped;

  return { snapshots, skipped, missing: Math.max(missing, 0) };
}

// ---------- 실행 ----------

async function main(): Promise<void> {
  const apiKey = requireEnv("SEOUL_API_KEY");
  const supabase = createClient(
    requireEnv("SUPABASE_URL"),
    requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false } },
  );

  const targetIds = await loadTargetStationIds(supabase);
  const { rows, serverTime } = await fetchAllRows(apiKey);
  console.log(`API 수신: 전체 ${rows.length}개 대여소 (응답 시각 ${serverTime.toISOString()})`);

  const { snapshots, skipped, missing } = buildSnapshots(rows, targetIds, serverTime);
  if (skipped > 0) console.warn(`불량 데이터 ${skipped}건 건너뜀`);
  if (missing > 0) console.warn(`DB에는 있으나 API 응답에 없는 대여소 ${missing}개`);
  if (snapshots.length === 0) {
    throw new Error("저장할 스냅샷이 없습니다. 대여소 번호 형식이 바뀌었는지 확인하세요.");
  }

  await saveSnapshots(supabase, snapshots);
  console.log(
    `저장 완료: ${TARGET_DISTRICTS.join("·")} 스냅샷 ${snapshots.length}건 (대상 ${targetIds.size}개 중)`,
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1; // process.exit()은 Windows에서 비동기 핸들 정리 중 assertion 오류를 낼 수 있다
});
