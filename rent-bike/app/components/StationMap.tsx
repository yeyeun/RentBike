"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import type { StationStatus } from "@/lib/stations";

/** 첫 화면 중심: 수집 대상(동작·서초·강남) 가운데쯤인 고속터미널역 부근 */
const INITIAL_CENTER = { lat: 37.5047, lng: 127.0049 };
const INITIAL_LEVEL = 6; // 숫자가 작을수록 확대

const APP_KEY = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;

export default function StationMap({ stations }: { stations: StationStatus[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<kakao.maps.Map | null>(null);
  const [failed, setFailed] = useState(false);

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
    const markers = stations.map(
      (s) =>
        new window.kakao.maps.Marker({
          map,
          position: new window.kakao.maps.LatLng(s.lat, s.lng),
          title: `${s.name} · ${s.bikesAvailable}대`,
        }),
    );
    return () => markers.forEach((marker) => marker.setMap(null));
  }, [map, stations]);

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
      {failed && (
        <Notice>
          카카오맵을 불러오지 못했습니다. JavaScript 키와 등록한 도메인을 확인해 주세요.
        </Notice>
      )}
    </>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="absolute inset-0 flex items-center justify-center p-6 text-center">
      {children}
    </p>
  );
}
