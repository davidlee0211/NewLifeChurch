// 서버가 화면에 보내는 데이터 모양
import type { BattleState, Equip, Job, Qt, Quiz, Slot } from "./rules";
export type Kid = {
  id: string; name: string; job: Job | null; e: Equip; own: Record<Slot, number[]>; skills: Record<Job, number>;
  xp: number; gems: number; days: number;
};
export type Quest = { id: string; kidId: string; kind: "qt" | "verse"; day: string; week: string; ref: string; body: string; status: "wait" | "ok" | "again"; cheer: string };
/** 큐티의 '세 번 읽기' 문장: 본문 장절과 그 문장이 있는 쪽의 그림 (없으면 빈 글자) */
export type Memory = { day: string; ref: string; passage: string; image: string };
export type KidState = { church: string; stage: number; today: string; week: string; kid: Kid; quests: Quest[]; qt: (Qt & { su?: string }) | null; verses: [string, string][]; memory: Memory[] };
export type ParentState = { church: string; kids: Kid[]; quests: Quest[] };
export type TeacherKid = Kid & { att: boolean; siblings: string[] };
export type TeacherState = {
  church: { name: string; code: string; stage: number; su: boolean }; me: { id: string; name: string; owner: boolean }; today: string; week: string;
  kids: TeacherKid[]; pending: Quest[]; quiz: Record<string, Quiz[]>;
  teachers: { id: string; name: string; loginId: string; owner: boolean }[]; battle: { id: string; state: BattleState } | null;
};
/** 선생님이 날짜별로 보는 말씀 */
export type DayWord = { qt: string; ask: string; images: string[]; verses: [string, string][] };
export type Codes = Record<string, { kid: string; parent: string }>;
