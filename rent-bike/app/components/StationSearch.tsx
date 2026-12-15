import { useState } from "react";
import { getAvailabilityLevel } from "@/lib/availability";
import { searchStations } from "@/lib/search";
import type { StationStatus } from "@/lib/stations";

const MAX_RESULTS = 20;

/** 지도 위의 대여소 이름 검색창. */
export default function StationSearch({
  stations,
  onSelect,
}: {
  stations: StationStatus[];
  onSelect: (station: StationStatus) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false); // 결과 목록 표시 여부
  const results = searchStations(stations, query);

  function select(station: StationStatus) {
    setQuery(station.name);
    setOpen(false);
    onSelect(station);
  }

  return (
    <form
      role="search"
      className="absolute top-2 left-2 z-20 w-72 max-w-[calc(100%-1rem)] text-sm text-neutral-900"
      // Enter를 누르면 첫 번째 결과로 간다.
      onSubmit={(e) => {
        e.preventDefault();
        if (results.length > 0) select(results[0]);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <input
        type="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="대여소 이름 검색"
        aria-label="대여소 이름 검색"
        className="w-full rounded-md border border-black/10 bg-white px-3 py-2 text-base shadow"
      />
      {open && query.trim() && (
        <div className="mt-1 overflow-hidden rounded-md border border-black/10 bg-white shadow-lg">
          {results.length === 0 ? (
            <p className="px-3 py-2 text-neutral-500">
              검색 결과가 없습니다. 지금은 동작·서초·강남구만 볼 수 있어요.
            </p>
          ) : (
            <ul className="max-h-72 overflow-y-auto">
              {results.slice(0, MAX_RESULTS).map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => select(s)}
                    className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left hover:bg-neutral-100"
                  >
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: getAvailabilityLevel(s.bikesAvailable).color }}
                    />
                    <span className="grow break-keep">{s.name}</span>
                    <span className="shrink-0 text-neutral-500">{s.bikesAvailable}대</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {results.length > MAX_RESULTS && (
            <p className="border-t border-black/10 px-3 py-1.5 text-xs text-neutral-500">
              {results.length}곳 중 {MAX_RESULTS}곳만 표시합니다. 더 자세히 입력해 주세요.
            </p>
          )}
        </div>
      )}
    </form>
  );
}
