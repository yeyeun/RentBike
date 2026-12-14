/** 남은 대수에 따른 구분. 앞에서부터 처음 맞는 단계를 쓴다. */
export const AVAILABILITY_LEVELS = [
  { max: 0, label: "0대", color: "#dc2626" },
  { max: 3, label: "1~3대", color: "#eab308" },
  { max: Infinity, label: "4대 이상", color: "#16a34a" },
] as const;

export type AvailabilityLevel = (typeof AVAILABILITY_LEVELS)[number];

export function getAvailabilityLevel(bikes: number): AvailabilityLevel {
  return AVAILABILITY_LEVELS.find((level) => bikes <= level.max) ?? AVAILABILITY_LEVELS[2];
}
