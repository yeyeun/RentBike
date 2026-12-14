/** 카카오맵 JavaScript SDK 중 이 프로젝트에서 쓰는 부분만 선언한다. */
declare namespace kakao.maps {
  function load(callback: () => void): void;

  class LatLng {
    constructor(lat: number, lng: number);
  }

  class Map {
    constructor(container: HTMLElement, options: { center: LatLng; level?: number });
  }

  class Marker {
    constructor(options: { map?: Map; position: LatLng; title?: string });
    setMap(map: Map | null): void;
  }
}

interface Window {
  kakao: typeof kakao;
}
