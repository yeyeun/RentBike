/** 띄어쓰기와 영문 대소문자 차이는 무시하고 비교한다. */
function normalize(text: string): string {
  return text.replace(/\s+/g, "").toLowerCase();
}

/**
 * 이름에 검색어가 들어간 대여소를 찾는다.
 * 검색어로 시작하는 이름을 먼저, 그다음은 가나다순으로 돌려준다.
 */
export function searchStations<T extends { name: string }>(stations: T[], query: string): T[] {
  const keyword = normalize(query);
  if (!keyword) return [];

  const startsWith = (s: T) => Number(normalize(s.name).startsWith(keyword));

  return stations
    .filter((s) => normalize(s.name).includes(keyword))
    .sort((a, b) => startsWith(b) - startsWith(a) || a.name.localeCompare(b.name, "ko"));
}
