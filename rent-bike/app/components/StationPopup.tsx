import { getAvailabilityLevel } from "@/lib/availability";
import type { StationStatus } from "@/lib/stations";

/** 마커를 눌렀을 때 마커 위에 뜨는 대여소 정보. */
export default function StationPopup({
  station,
  onClose,
}: {
  station: StationStatus;
  onClose: () => void;
}) {
  const { color } = getAvailabilityLevel(station.bikesAvailable);

  return (
    // 아래 여백은 마커를 가리지 않기 위한 높이
    <div className="pb-10">
      <div className="w-56 rounded-lg border border-black/10 bg-white p-3 text-sm whitespace-normal text-neutral-900 shadow-lg">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-semibold break-keep">{station.name}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="-mt-1 -mr-1 cursor-pointer px-1 text-lg leading-none text-neutral-500"
          >
            ×
          </button>
        </div>
        <p className="mt-2 flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ backgroundColor: color }} />
          남은 자전거 <strong>{station.bikesAvailable}대</strong>
        </p>
        <p className="mt-1 text-neutral-500">
          거치대 {station.rackTotal}개 · 대여소 번호 {station.id}
        </p>
      </div>
    </div>
  );
}
