/**
 * 대여소 정보 엑셀을 Supabase `stations`에 적재한다.
 *
 * 데이터: 서울 열린데이터광장 "서울시 공공자전거 따릉이 대여소 정보" (OA-13252)
 * 실행: npm run seed:stations [엑셀 경로]
 *   경로를 생략하면 data/ 폴더의 첫 번째 .xlsx 파일을 쓴다.
 * 필요한 환경변수: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 *
 * 몇 번 다시 실행해도 안전하다(upsert). 새 엑셀이 나오면 다시 돌리면 된다.
 */
import { createClient } from "@supabase/supabase-js";
import { readSheet } from "read-excel-file/node";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.resolve(import.meta.dirname, "..", "data");
const FIRST_DATA_ROW = 5; // 인덱스 기준. 0~4행(1~5행)은 병합된 헤더
const UPSERT_CHUNK = 500;

// 엑셀 컬럼 인덱스 (0부터 시작)
const COL = {
  number: 0, // 대여소 번호
  name: 1, // 보관소(대여소)명
  district: 2, // 자치구
  lat: 4, // 위도
  lng: 5, // 경도
  rackLcd: 7, // LCD형 거치대수
  rackQr: 8, // QR형 거치대수
} as const;

interface StationRow {
  id: string;
  name: string;
  district: string;
  lat: number;
  lng: number;
  rack_total: number;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`환경변수 ${name} 가 설정되지 않았습니다.`);
  return value;
}

function findExcelPath(arg: string | undefined): string {
  if (arg) return path.resolve(arg);
  const file = fs.readdirSync(DATA_DIR).find((f) => f.endsWith(".xlsx") && !f.startsWith("~$"));
  if (!file) throw new Error(`${DATA_DIR} 에서 .xlsx 파일을 찾지 못했습니다.`);
  return path.join(DATA_DIR, file);
}

function toNumber(value: unknown): number {
  return typeof value === "number" ? value : Number(value);
}

async function readStations(file: string): Promise<{ stations: StationRow[]; skipped: number }> {
  const rows = await readSheet(file);

  const stations: StationRow[] = [];
  let skipped = 0;

  for (const row of rows.slice(FIRST_DATA_ROW)) {
    const number = toNumber(row[COL.number]);
    if (!Number.isInteger(number)) continue; // 빈 줄이나 각주

    const name = String(row[COL.name] ?? "").trim();
    const district = String(row[COL.district] ?? "").trim();
    const lat = toNumber(row[COL.lat]);
    const lng = toNumber(row[COL.lng]);
    // 설치 형태에 따라 LCD형 또는 QR형 컬럼 한쪽에만 값이 있다.
    const rack = toNumber(row[COL.rackLcd]) || toNumber(row[COL.rackQr]);

    if (!name || !district || ![lat, lng].every(Number.isFinite)) {
      skipped++;
      continue;
    }

    stations.push({
      id: String(number),
      name,
      district,
      lat,
      lng,
      rack_total: Number.isFinite(rack) ? rack : 0,
    });
  }
  return { stations, skipped };
}

async function main(): Promise<void> {
  const file = findExcelPath(process.argv[2]);
  console.log(`읽는 파일: ${path.basename(file)}`);

  const { stations, skipped } = await readStations(file);
  if (skipped > 0) console.warn(`필수 값이 없어 건너뜀: ${skipped}건`);
  if (stations.length === 0) throw new Error("적재할 대여소가 없습니다. 엑셀 구조를 확인하세요.");

  const byDistrict = new Map<string, number>();
  for (const s of stations) byDistrict.set(s.district, (byDistrict.get(s.district) ?? 0) + 1);
  console.log(`파싱 완료: ${stations.length}개, ${byDistrict.size}개 자치구`);

  const supabase = createClient(
    requireEnv("SUPABASE_URL"),
    requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false } },
  );

  for (let i = 0; i < stations.length; i += UPSERT_CHUNK) {
    const { error } = await supabase
      .from("stations")
      .upsert(stations.slice(i, i + UPSERT_CHUNK), { onConflict: "id" });
    if (error) throw new Error(`stations 저장 실패: ${error.message}`);
  }
  console.log("적재 완료");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1; // process.exit()은 Windows에서 비동기 핸들 정리 중 assertion 오류를 낼 수 있다
});
