"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AVAILABILITY_LEVELS,
  getAvailabilityLevel,
  type AvailabilityLevel,
} from "@/lib/availability";
import type { StationStatus } from "@/lib/stations";
import StationPopup from "./StationPopup";
import StationSearch from "./StationSearch";

/** 첫 화면 중심: 수집 대상(동작·서초·강남) 가운데쯤인 고속터미널역 부근 */
const INITIAL_CENTER = { lat: 37.5047, lng: 127.0049 };
const INITIAL_LEVEL = 6; // 숫자가 작을수록 확대
const FOCUS_LEVEL = 3; // 검색한 대여소를 보여줄 때의 확대 정도

const APP_KEY = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;

const MARKER = { width: 24, height: 32 };

/** 색을 입힌 핀 모양 마커 이미지. 핀의 뾰족한 끝이 대여소 좌표에 오게 한다. */
function createMarkerImage({ color }: AvailabilityLevel) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${MARKER.width}" height="${MARKER.height}" viewBox="0 0 24 32"><path d="M12 1C5.9 1 1 5.9 1 12c0 8 11 19 11 19s11-11 11-19C23 5.9 18.1 1 12 1z" fill="${color}" stroke="#fff" stroke-width="1.5"/><circle cx="12" cy="12" r="4" fill="#fff"/></svg>`;
  return new window.kakao.maps.MarkerImage(
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    new window.kakao.maps.Size(MARKER.width, MARKER.height),
    { offset: new window.kakao.maps.Point(MARKER.width / 2, MARKER.height) },
  );
}

export default function StationMap({ stations }: { stations: StationStatus[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<kakao.maps.Map | null>(null);
  const [failed, setFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // 카카오 오버레이에 넘길 빈 요소. 팝업 내용은 React가 이 안에 그린다.
  const [popupElement] = useState(() =>
    typeof document === "undefined" ? null : document.createElement("div"),
  );
  // 데이터가 갱신돼도 열린 팝업은 새 값을 보여 준다.
  const selected = stations.find((s) => s.id === selectedId) ?? null;

  // 지도 생성. 스크립트가 로드된 뒤(다시 마운트될 때 포함) 한 번 불린다.
  function initMap() {
    window.kakao.maps.load(() => {
      const container = containerRef.current;
      if (!container) return;
      container.replaceChildren();
      setMap(
        new window.kakao.maps.Map(container, {
          center: new window.kakao.maps.LatLng(INITIAL_CENTER.lat, INITIAL_CENTER.lng),
          level: INITIAL_LEVEL,
        }),
      );
    });
  }

  useEffect(() => {
    if (!map) return;
    const images = new Map(
      AVAILABILITY_LEVELS.map((level) => [level, createMarkerImage(level)]),
    );
    const markers = stations.map((s) => {
      const marker = new window.kakao.maps.Marker({
        map,
        position: new window.kakao.maps.LatLng(s.lat, s.lng),
        image: images.get(getAvailabilityLevel(s.bikesAvailable)),
        title: `${s.name} · ${s.bikesAvailable}대`,
        clickable: true, // 마커 클릭이 지도 클릭(팝업 닫기)으로 이어지지 않게 한다
      });
      window.kakao.maps.event.addListener(marker, "click", () => setSelectedId(s.id));
      return marker;
    });
    return () => markers.forEach((marker) => marker.setMap(null));
  }, [map, stations]);

  // 지도의 빈 곳을 누르면 팝업을 닫는다.
  useEffect(() => {
    if (!map) return;
    const close = () => setSelectedId(null);
    window.kakao.maps.event.addListener(map, "click", close);
    return () => window.kakao.maps.event.removeListener(map, "click", close);
  }, [map]);

  useEffect(() => {
    if (!map || !selected || !popupElement) return;
    const overlay = new window.kakao.maps.CustomOverlay({
      map,
      position: new window.kakao.maps.LatLng(selected.lat, selected.lng),
      content: popupElement,
      yAnchor: 1,
      zIndex: 10,
      clickable: true,
    });
    return () => overlay.setMap(null);
  }, [map, selected, popupElement]);

  // 검색 결과를 고르면 그 대여소로 이동하고 팝업을 연다.
  function focusStation(station: StationStatus) {
    if (!map) return;
    map.setLevel(FOCUS_LEVEL);
    map.setCenter(new window.kakao.maps.LatLng(station.lat, station.lng));
    setSelectedId(station.id);
  }

  if (!APP_KEY) {
    return <Notice>환경변수 NEXT_PUBLIC_KAKAO_MAP_KEY 가 설정되지 않았습니다.</Notice>;
  }

  return (
    <>
      <Script
        src={`https://dapi.kakao.com/v2/maps/sdk.js?appkey=${APP_KEY}&autoload=false`}
        onReady={initMap}
        onError={() => setFailed(true)}
      />
      <div ref={containerRef} className="absolute inset-0" />
      {map && <StationSearch stations={stations} onSelect={focusStation} />}
      <Legend />
      {selected &&
        popupElement &&
        createPortal(
          <StationPopup station={selected} onClose={() => setSelectedId(null)} />,
          popupElement,
        )}
      {failed && (
        <Notice>
          카카오맵을 불러오지 못했습니다. JavaScript 키와 등록한 도메인을 확인해 주세요.
        </Notice>
      )}
    </>
  );
}

function Legend() {
  return (
    <ul className="absolute right-2 bottom-2 z-10 flex gap-3 rounded-md bg-white/90 px-3 py-1.5 text-xs text-neutral-900 shadow">
      {AVAILABILITY_LEVELS.map(({ label, color }) => (
        <li key={label} className="flex items-center gap-1">
          <span className="size-2.5 rounded-full" style={{ backgroundColor: color }} />
          {label}
        </li>
      ))}
    </ul>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="absolute inset-0 flex items-center justify-center p-6 text-center">
      {children}
    </p>
  );
}
