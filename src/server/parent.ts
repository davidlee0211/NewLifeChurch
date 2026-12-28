import "server-only";
import type { ParentState } from "@/game/types";
import { kidsWhere, review, str, toQuest, uuid, type Input } from "./common";
import { db, Fail, must } from "./db";
import type { Row } from "./session";

type Ctx = { me: Row; church: Row };
export async function state({ me, church }: Ctx): Promise<ParentState> {
  const kids = (await kidsWhere("guardian_id", me.id)).map((k) => k.kid);
  // 아이마다 따로 가져와야 한 아이의 기록이 많아도 다른 아이의 퀘스트가 밀려나지 않는다
  const lists = await Promise.all(kids.map((k) => must(db().from("lk_quests").select("*").eq("kid_id", k.id).order("created_at", { ascending: false }).limit(60)) as Promise<Row[]>));
  return { church: church.name, kids, quests: lists.flat().map(toQuest) };
}
export const actions: Record<string, (c: Ctx, i: Input) => Promise<unknown>> = {
  state: async () => {},
  review: async ({ me }, i) => {
    const { data: q } = await db().from("lk_quests").select("id, kid:lk_kids!inner(guardian_id)").eq("id", uuid(i.quest)).eq("kid.guardian_id", me.id).maybeSingle();
    if (!q) throw new Fail("퀘스트를 찾을 수 없어요.", 404);
    return { gain: await review(q.id, i.ok === true, str(i.cheer, 60), "parent") };
  },
};
