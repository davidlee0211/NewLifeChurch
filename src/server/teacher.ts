import "server-only";
import { addDays, allDown, checkQuiz, DEFAULT_ASK, isQtDay, level, newBattle, QUIZ_MAX, type BattleState, type Quiz } from "@/game/rules";
import type { Codes, DayWord, TeacherState } from "@/game/types";
import { teacherFields } from "./auth";
import { dates, int, jobOf, kidsWhere, quizFor, review, setJob, startXp, str, toQuest, uuid, type Input } from "./common";
import { db, Fail, isDuplicate, must } from "./db";
import { suImages, suRef } from "./su";
import { checkPassword, hashPassword, limit, newCode, signIn, type Row } from "./session";

type Ctx = { me: Row; church: Row };
export async function state({ me, church }: Ctx): Promise<TeacherState> {
  const { today, week } = dates(church), next = addDays(week, 7), late = addDays(today, -3), c = church.id;
  const [ks, att, wait, w0, w1, ts, bs, ch] = await Promise.all([
    kidsWhere("church_id", c),
    must(db().from("lk_attendance").select("kid_id").eq("church_id", c).eq("sunday", week)) as Promise<Row[]>,
    must(db().from("lk_quests").select("*").eq("church_id", c).eq("status", "wait").lte("day", late).order("created_at").limit(500)) as Promise<Row[]>,
    quizFor(church, week), quizFor(church, next),
    must(db().from("lk_teachers").select("id, name, login_id, is_owner").eq("church_id", c).order("created_at")) as Promise<Row[]>,
    must(db().from("lk_battles").select("id, state").eq("church_id", c).eq("status", "active")) as Promise<Row[]>,
    must(db().from("lk_churches").select("stage").eq("id", c).single()) as Promise<Row>,
  ]);
  const here = new Set(att.map((a) => a.kid_id));
  return {
    church: { name: church.name, code: church.code, stage: ch.stage }, me: { id: me.id, name: me.name, owner: me.is_owner }, today, week,
    kids: ks.map(({ row, kid }) => ({
      ...kid, att: here.has(kid.id),
      siblings: ks.filter((o) => o.row.guardian_id === row.guardian_id && o.kid.id !== kid.id).map((o) => o.kid.id),
    })),
    pending: wait.map(toQuest),
    quiz: { [week]: w0, [next]: w1 },
    teachers: ts.map((t) => ({ id: t.id, name: t.name, loginId: t.login_id, owner: t.is_owner })),
    battle: bs[0] ? { id: bs[0].id, state: bs[0].state } : null,
  };
}

/** 우리 교회 아이인지 확인 */
async function kidOf({ church }: Ctx, id: unknown) {
  const { data } = await db().from("lk_kids").select("*").eq("id", uuid(id)).eq("church_id", church.id).maybeSingle();
  if (!data) throw new Fail("아이를 찾을 수 없어요.", 404);
  return data as Row;
}
/** 겹치지 않는 코드를 찾을 때까지 다시 시도 */
async function withCode<T>(digits: 4 | 6, run: (code: string) => Promise<T>): Promise<T> {
  for (let n = 0; ; n++) try { return await run(newCode(digits)); } catch (e) { if (!isDuplicate(e) || n > 30) throw e; }
}
const newGuardian = (church: string) => withCode(6, async (code) => ((await must(db().from("lk_guardians").insert({ church_id: church, code }).select("id").single())) as Row).id as string);
async function dropEmptyGuardian(id: string) {
  const { count } = await db().from("lk_kids").select("id", { count: "exact", head: true }).eq("guardian_id", id);
  if (count === 0) await db().from("lk_guardians").delete().eq("id", id);
}
const patch = (id: string, v: Row) => must(db().from("lk_kids").update(v).eq("id", id).select("id"));
const battleOf = async ({ church }: Ctx, id: unknown) => {
  const { data } = await db().from("lk_battles").select("*").eq("id", uuid(id)).eq("church_id", church.id).eq("status", "active").maybeSingle();
  if (!data) throw new Fail("이미 끝난 보스전이에요.", 409);
  return data as Row & { state: BattleState };
};
/** 지금의 레벨, 기술, 장비로 새 전투를 만든다 */
async function lineUp(church: Row, b: number, correct: number, ids: string[]) {
  const all = new Map((await kidsWhere("church_id", church.id)).map((k) => [k.kid.id, k.kid]));
  const ks = Array.from(new Set(ids)).map((id) => all.get(id)).filter((k) => k !== undefined);
  if (!ks.length || ks.length !== ids.length) throw new Fail("함께할 친구를 다시 골라 주세요.");
  return newBattle(b, correct, ks.map((k) => {
    if (!k.job) throw new Fail(`${k.name} 친구의 직업을 먼저 골라 주세요.`);
    return { id: k.id, name: k.name, job: k.job, lv: level(k.xp), sk: k.skills[k.job], e: k.e };
  }));
}
const ownerOnly = ({ me }: Ctx) => { if (!me.is_owner) throw new Fail("교회를 만든 선생님만 할 수 있어요.", 403); };

export const actions: Record<string, (c: Ctx, i: Input) => Promise<unknown>> = {
  state: async () => {},
  attend: async (c, i) => {
    const k = await kidOf(c, i.kid);
    const { error } = await db().rpc("lk_attend", { p_kid: k.id, p_sunday: dates(c.church).week, p_on: i.on === true });
    if (error) throw new Error(error.message);
  },
  review: async ({ church }, i) => {
    const { data: q } = await db().from("lk_quests").select("id").eq("id", uuid(i.quest)).eq("church_id", church.id).maybeSingle();
    if (!q) throw new Fail("퀘스트를 찾을 수 없어요.", 404);
    return { gain: await review(q.id, i.ok === true, str(i.cheer, 60), "teacher") };
  },
  addKid: async (c, i) => {
    const name = str(i.name, 12, 1).replace(/\s+/g, " "), church_id = c.church.id;
    const sib = i.sibling ? await kidOf(c, i.sibling) : null;
    const start_xp = await startXp(church_id);
    const guardian_id = sib ? sib.guardian_id : await newGuardian(church_id);
    const row = await withCode(4, async (code) => (await must(db().from("lk_kids").insert({ church_id, guardian_id, name, code, start_xp }).select("id").single())) as Row);
    return { id: row.id };
  },
  rename: async (c, i) => { await patch((await kidOf(c, i.kid)).id, { name: str(i.name, 12, 1) }); },
  job: async (c, i) => { await setJob(await kidOf(c, i.kid), jobOf(i.job)); },
  sibling: async (c, i) => {
    const k = await kidOf(c, i.kid), s = i.sibling ? await kidOf(c, i.sibling) : null;
    if (s?.id === k.id) throw new Fail("다른 아이를 골라 주세요.");
    if (s?.guardian_id === k.guardian_id) return;
    await patch(k.id, { guardian_id: s ? s.guardian_id : await newGuardian(c.church.id) });
    await dropEmptyGuardian(k.guardian_id);
  },
  delKid: async (c, i) => {
    const k = await kidOf(c, i.kid);
    await must(db().from("lk_kids").delete().eq("id", k.id).select("id"));
    await dropEmptyGuardian(k.guardian_id);
  },
  /** 코드는 평소 데이터에 넣지 않고, 선생님이 볼 때만 따로 보낸다 */
  codes: async ({ church }) => {
    const rows = (await must(db().from("lk_kids").select("id, code, guardian:lk_guardians(code)").eq("church_id", church.id))) as unknown as { id: string; code: string; guardian: { code: string } }[];
    return { codes: Object.fromEntries(rows.map((r) => [r.id, { kid: r.code, parent: r.guardian.code }])) as Codes };
  },
  reissue: async (c, i) => {
    const k = await kidOf(c, i.kid);
    if (i.who === "parent") await withCode(6, (code) => must(db().from("lk_guardians").update({ code }).eq("id", k.guardian_id).select("id")));
    else await withCode(4, (code) => patch(k.id, { code }));
  },
  quiz: async ({ church }, i) => {
    const { week } = dates(church), at = i.week as string;
    if (![week, addDays(week, 7)].includes(at)) throw new Fail("이번 주나 다음 주만 고칠 수 있어요.");
    const list = (Array.isArray(i.quiz) ? i.quiz.slice(0, QUIZ_MAX + 20) : []).map((x): Quiz => ({ q: str(x?.q, 200), o: (Array.isArray(x?.o) ? x.o.slice(0, 4) : []).map((t: unknown) => str(t, 100)), a: int(x?.a, -1, 3) }));
    let quiz: Quiz[];
    try { quiz = checkQuiz(list); } catch (e) { throw new Fail((e as Error).message); }
    await must(db().from("lk_weekly").upsert({ church_id: church.id, week: at, data: { quiz } }).select("week"));
  },
  /** 하루치 말씀 (앞뒤 4주) */
  day: async ({ church }, i): Promise<DayWord> => {
    const { week } = dates(church), day = typeof i.day === "string" && /^\d{4}-\d\d-\d\d$/.test(i.day) && i.day >= addDays(week, -34) && i.day <= addDays(week, 26) ? i.day : "";
    if (!day || Number.isNaN(Date.parse(day)) || !isQtDay(day)) throw new Fail("볼 수 없는 날짜예요.");
    const [qt, images] = await Promise.all([suRef(day), suImages(day).catch(() => [] as string[])]);
    return { qt, ask: DEFAULT_ASK, images };
  },
  addTeacher: async (c, i) => {
    ownerOnly(c);
    const t = teacherFields(i);
    try { await must(db().from("lk_teachers").insert({ church_id: c.church.id, name: t.name, login_id: t.loginId, password_hash: await hashPassword(t.password) }).select("id")); }
    catch (e) { if (isDuplicate(e)) throw new Fail("이미 있는 아이디예요."); throw e; }
  },
  delTeacher: async (c, i) => {
    ownerOnly(c);
    await must(db().from("lk_teachers").delete().eq("id", uuid(i.teacher)).eq("church_id", c.church.id).eq("is_owner", false).select("id"));
  },
  password: async ({ me }, i) => {
    await limit("pw:" + me.id, 8, 10);
    if (!(await checkPassword(str(i.old, 100), me.password_hash))) throw new Fail("지금 비밀번호가 맞지 않아요.");
    const pw = str(i.password, 100);
    if (pw.length < 8) throw new Fail("비밀번호는 8자 이상이어야 해요.");
    const hash = await hashPassword(pw);
    await must(db().from("lk_teachers").update({ password_hash: hash }).eq("id", me.id).select("id"));
    signIn("teacher", me.id, hash);
  },
  battleStart: async ({ church }, i) => {
    const b = int(i.stage, 0, Math.min(9, church.stage)), correct = int(i.correct, 0, 5);
    const ids = Array.isArray(i.kids) ? i.kids.map(uuid) : [];
    const state = await lineUp(church, b, correct, ids);
    await db().from("lk_battles").update({ status: "ended" }).eq("church_id", church.id).eq("status", "active");
    await must(db().from("lk_battles").insert({ church_id: church.id, stage: b, kid_ids: state.p.map((f) => f.id), state }).select("id"));
  },
  /** 진행 상황만 받는다. 참가자와 단계는 서버에 저장된 것을 그대로 쓴다. */
  battleSave: async (c, i) => {
    const b = await battleOf(c, i.id), s = b.state, n = (i.state || {}) as Input, p = Array.isArray(n.p) ? (n.p as unknown[]) : [];
    if (p.length !== s.p.length) throw new Fail("잘못된 요청이에요.");
    const state: BattleState = {
      ...s, hp: int(n.hp, 0, s.max), i: int(n.i, 0, s.p.length - 1), r: int(n.r, 1, 9999), sh: Math.max(0, Math.min(0.9, Number(n.sh) || 0)),
      p: s.p.map((f, j) => ({ ...f, hp: int(p[j], 0, 1000) })),
    };
    await must(db().from("lk_battles").update({ state }).eq("id", b.id).eq("status", "active").select("id"));
  },
  /** 진 다음 같은 친구들, 같은 오라로 처음부터 다시 */
  battleRetry: async (c, i) => {
    const b = await battleOf(c, i.id), s = b.state;
    if (s.hp <= 0 || !allDown(s)) throw new Fail("아직 끝나지 않은 보스전이에요.");
    const state = await lineUp(c.church, s.b, s.l, s.p.map((f) => f.id));
    await must(db().from("lk_battles").update({ state }).eq("id", b.id).eq("status", "active").select("id"));
  },
  battleEnd: async (c, i) => { const b = await battleOf(c, i.id); await must(db().from("lk_battles").update({ status: "ended" }).eq("id", b.id).select("id")); },
  battleWin: async (c, i) => {
    const b = await battleOf(c, i.id), first = b.stage >= c.church.stage;
    const gain = (await must(db().rpc("lk_win", { p_battle: b.id }))) as unknown as number;
    if (gain < 0) throw new Fail("이미 끝난 보스전이에요.", 409);
    return { gain, first };
  },
};
