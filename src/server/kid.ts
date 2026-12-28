import "server-only";
import { I } from "@/game/art";
import { COST, JOB, lines, qtOn, SLOTS, type Job, type Slot } from "@/game/rules";
import type { KidState } from "@/game/types";
import { dates, int, jobOf, kidsWhere, lookOf, setJob, str, toQuest, weeklyFor, type Input } from "./common";
import { db, Fail, must } from "./db";
import type { Row } from "./session";
import { suAllowed, suPage } from "./su";

type Ctx = { me: Row; church: Row };
export async function state({ me, church }: Ctx): Promise<KidState> {
  const { today, week } = dates(church);
  const [ks, quests, w] = await Promise.all([
    kidsWhere("id", me.id),
    must(db().from("lk_quests").select("*").eq("kid_id", me.id).order("created_at", { ascending: false }).limit(30)) as Promise<Row[]>,
    weeklyFor(church.id, week),
  ]);
  const qt = qtOn(w, today);
  if (qt && !suAllowed(church)) delete qt.su;
  return { church: church.name, stage: church.stage, today, week, kid: ks[0].kid, quests: quests.map(toQuest), qt, verses: w.verses };
}
const patch = (id: string, v: Row) => must(db().from("lk_kids").update(v).eq("id", id).select("id"));
const needJob = (me: Row) => { if (!me.job) throw new Fail("먼저 직업을 골라 주세요."); return me.job as Job; };

export const actions: Record<string, (c: Ctx, i: Input) => Promise<unknown>> = {
  state: async () => {},
  setup: async ({ me }, i) => { await patch(me.id, { job: jobOf(i.job), look: lookOf(i.look) }); },
  job: async ({ me }, i) => { await setJob(me, jobOf(i.job)); },
  look: async ({ me }, i) => { await patch(me.id, { look: lookOf(i.look) }); },
  qt: async ({ me, church }, i) => {
    const { today, week } = dates(church);
    if (!qtOn(await weeklyFor(church.id, week), today)) throw new Fail("오늘은 QT가 없는 날이에요.");
    const r = await must(db().rpc("lk_send_quest", { p_kid: me.id, p_kind: "qt", p_day: today, p_week: week, p_ref: "", p_body: str(i.text, 300, 1) }));
    if ((r as unknown) === "done") throw new Fail("오늘 QT는 이미 보냈어요.");
  },
  /** 오늘 QT의 어린이 매일성경 그림 주소 */
  su: async ({ church }, i) => {
    const { today, week } = dates(church), qt = qtOn(await weeklyFor(church.id, week), today);
    if (!qt?.su || !suAllowed(church)) throw new Fail("오늘은 볼 수 있는 큐티가 없어요.");
    return { images: (await suPage(qt.su, i.grade === "high" ? "high" : "low")).images };
  },
  verse: async ({ me, church }, i) => {
    const { today, week } = dates(church), ref = str(i.ref, 100, 1);
    if (!lines((await weeklyFor(church.id, week)).verses, 2).some((v) => v[0] === ref)) throw new Fail("이번 주 구절이 아니에요.");
    const r = (await must(db().rpc("lk_send_quest", { p_kid: me.id, p_kind: "verse", p_day: today, p_week: week, p_ref: ref, p_body: "" }))) as unknown;
    if (r === "done") throw new Fail("이미 보낸 구절이에요.");
    if (r === "full") throw new Fail("이번 주 암송은 세 절까지예요.");
  },
  /** 이미 있으면 입고, 없으면 사서 입는다 */
  item: async ({ me }, i) => {
    const job = needJob(me), slot = i.slot as Slot;
    if (!SLOTS.includes(slot)) throw new Fail("잘못된 요청이에요.");
    const item = int(i.item, 0, I[slot].length - 1);
    if (slot === "wep" && !JOB[job].wep.includes(item)) throw new Fail("이 직업은 쓸 수 없는 무기예요.");
    const r = (await must(db().rpc("lk_buy", { p_kid: me.id, p_slot: slot, p_item: item, p_cost: I[slot][item][1] }))) as unknown;
    if (r === "poor") throw new Fail("빛의 조각이 모자라요. QT와 암송으로 모아 보세요!");
    await patch(me.id, slot === "wep" ? { weapons: { ...me.weapons, [job]: item } } : { gear: { ...me.gear, [slot]: item } });
    return { bought: r === "ok" };
  },
  skill: async ({ me }, i) => {
    const job = needJob(me), to = int(i.to, 2, 5);
    const r = (await must(db().rpc("lk_skill_up", { p_kid: me.id, p_job: job, p_to: to, p_cost: COST[to] }))) as unknown;
    if (r === "poor") throw new Fail("빛의 조각이 모자라요.");
    if (r === "stale") throw new Fail("기술 단계가 바뀌었어요. 다시 확인해 주세요.");
  },
};
