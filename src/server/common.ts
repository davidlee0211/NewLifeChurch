import "server-only";
import { JOBS, level, sundayOf, todayIn, type Job, type Weekly, DEFAULT_WEEKLY, SLOTS, WEEKDAYS } from "@/game/rules";
import type { Kid, Quest } from "@/game/types";
import { db, Fail, must } from "./db";
import type { Row } from "./session";
import { suAllowed } from "./su";

export type Input = Record<string, unknown>;
export const str = (v: unknown, max: number, min = 0) => {
  const s = typeof v === "string" ? v.normalize("NFC").trim() : "";
  if (s.length < min) throw new Fail("빈칸을 채워 주세요.");
  if (s.length > max) throw new Fail(`${max}자까지 적을 수 있어요.`);
  return s;
};
export const int = (v: unknown, min: number, max: number) => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) throw new Fail("잘못된 요청이에요.");
  return v;
};
export const uuid = (v: unknown) => {
  if (typeof v !== "string" || !/^[0-9a-f-]{36}$/i.test(v)) throw new Fail("잘못된 요청이에요.");
  return v;
};
export const jobOf = (v: unknown) => {
  if (!JOBS.includes(v as Job)) throw new Fail("직업을 골라 주세요.");
  return v as Job;
};
export const lookOf = (v: unknown) => {
  const o = (v || {}) as Input;
  return { skin: int(o.skin, 0, 3), hair: int(o.hair, 0, 3), hc: int(o.hc, 0, 4), eye: int(o.eye, 0, 3) };
};

export const dates = (church: Row) => { const today = todayIn(church.tz); return { today, week: sundayOf(today) }; };

export function toKid(k: Row, t?: Row): Kid {
  return {
    id: k.id, name: k.name, job: k.job, e: { ...k.look, ...k.gear, wep: k.job ? k.weapons[k.job] : 0 }, own: k.own, skills: k.skills,
    gems: t?.gems ?? 0, xp: (t?.earned ?? 0) + k.start_xp, days: t?.days ?? 0,
  };
}
export async function kidsWhere(column: "id" | "guardian_id" | "church_id", value: string) {
  const rows = (await must(db().from("lk_kids").select("*").eq(column, value).order("created_at"))) as Row[];
  if (!rows.length) return [];
  const q = db().from("lk_totals").select("*");
  const totals = (await must(column === "church_id" ? q.eq("church_id", value) : q.in("kid_id", rows.map((r) => r.id)))) as Row[];
  const by = new Map(totals.map((t) => [t.kid_id, t]));
  return rows.map((r) => ({ row: r, kid: toKid(r, by.get(r.id)) }));
}
export const toQuest = (q: Row): Quest => ({ id: q.id, kidId: q.kid_id, kind: q.kind, day: q.day, week: q.week, ref: q.ref, body: q.body, status: q.status, cheer: q.cheer });

/**
 * 그 주의 말씀. 없으면 가장 최근 것, 그것도 없으면 예시.
 * 매일성경을 자동으로 쓰는 교회는 그 주에 직접 저장한 QT와 암송만 남긴다 (지난주 것이 이어지지 않게).
 */
export async function weeklyFor(church: Row, week: string): Promise<Weekly> {
  const rows = (await must(db().from("lk_weekly").select("week, data").eq("church_id", church.id).lte("week", week).order("week", { ascending: false }).limit(1))) as Row[];
  const data: Weekly = rows[0]?.data ?? DEFAULT_WEEKLY, auto = suAllowed(church) && data.auto !== false;
  return auto && rows[0]?.week !== week ? { ...data, auto, qts: WEEKDAYS.map(() => ({ qt: "", ask: "" })), verses: "" } : { ...data, auto };
}

export async function setJob(kid: Row, job: Job) { await must(db().from("lk_kids").update({ job }).eq("id", kid.id).select("id")); }
export async function review(questId: string, ok: boolean, cheer: string, by: "parent" | "teacher") {
  const gain = (await must(db().rpc("lk_review", { p_quest: questId, p_ok: ok, p_cheer: cheer || (ok ? "정말 잘했어!" : "같이 다시 해보자!"), p_by: by }))) as unknown as number;
  if (gain < 0) throw new Fail("이미 확인한 퀘스트예요.");
  return gain;
}
/** 새로 온 아이는 평균보다 두 레벨 아래에서 시작 */
export async function startXp(churchId: string) {
  const all = await kidsWhere("church_id", churchId);
  if (!all.length) return 0;
  return Math.max(0, Math.floor(all.reduce((s, k) => s + level(k.kid.xp), 0) / all.length) - 2) * 100;
}
export { SLOTS };
