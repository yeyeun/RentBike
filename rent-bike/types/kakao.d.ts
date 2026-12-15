/** 카카오맵 JavaScript SDK 중 이 프로젝트에서 쓰는 부분만 선언한다. */
declare namespace kakao.maps {
  function load(callback: () => void): void;

  class LatLng {
    constructor(lat: number, lng: number);
  }

  class Map {
    constructor(container: HTMLElement, options: { center: LatLng; level?: number });
    setCenter(position: LatLng): void;
    setLevel(level: number): void;
  }

  class Size {
    constructor(width: number, height: number);
  }

  class Point {
    constructor(x: number, y: number);
  }

  class MarkerImage {
    constructor(src: string, size: Size, options?: { offset?: Point });
  }

  class Marker {
    constructor(options: {
      map?: Map;
      position: LatLng;
      title?: string;
      image?: MarkerImage;
      clickable?: boolean;
    });
    setMap(map: Map | null): void;
  }

  class CustomOverlay {
    constructor(options: {
      map?: Map;
      position: LatLng;
      content: HTMLElement;
      yAnchor?: number;
      zIndex?: number;
      clickable?: boolean;
    });
    setMap(map: Map | null): void;
  }

  namespace event {
    function addListener(target: Map | Marker, type: "click", handler: () => void): void;
    function removeListener(target: Map | Marker, type: "click", handler: () => void): void;
  }
}

interface Window {
  kakao: typeof kakao;
}
