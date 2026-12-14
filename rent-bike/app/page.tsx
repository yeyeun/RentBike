import { connection } from "next/server";
import { Suspense } from "react";
import { getLatestStations } from "@/lib/stations";
import StationMap from "./components/StationMap";

const timeFormat = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "long",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <Suspense fallback={<p className="p-4">대여소 정보를 불러오는 중…</p>}>
        <LiveMap />
      </Suspense>
    </main>
  );
}

async function LiveMap() {
  // 빌드 때 미리 만들지 않고, 접속할 때 DB를 읽는다.
  await connection();
  const { collectedAt, stations } = await getLatestStations();

  return (
    <>
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-3">
        <h1 className="text-lg font-semibold">따릉이 대여소 패턴 지도</h1>
        <p className="text-sm opacity-70">
          {collectedAt
            ? `${timeFormat.format(new Date(collectedAt))} 기준 · 대여소 ${stations.length}곳`
            : "아직 수집된 데이터가 없습니다."}
        </p>
      </header>
      <div className="relative flex-1">
        <StationMap stations={stations} />
      </div>
    </>
  );
}
