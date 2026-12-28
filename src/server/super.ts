import "server-only";
import { uuid, type Input } from "./common";
import { db, must } from "./db";
import type { Row } from "./session";

export async function state() {
  const rows = (await must(db().from("lk_churches").select("id, name, code, stage, created_at, kids:lk_kids(count), teachers:lk_teachers(count)").order("created_at", { ascending: false }))) as Row[];
  return { churches: rows.map((c) => ({ id: c.id as string, name: c.name as string, code: c.code as string, stage: c.stage as number, at: (c.created_at as string).slice(0, 10), kids: c.kids[0].count as number, teachers: c.teachers[0].count as number })) };
}
export type SuperState = Awaited<ReturnType<typeof state>>;
export const actions: Record<string, (i: Input) => Promise<unknown>> = {
  state: async () => {},
  delChurch: async (i) => { await must(db().from("lk_churches").delete().eq("id", uuid(i.church)).select("id")); },
};
