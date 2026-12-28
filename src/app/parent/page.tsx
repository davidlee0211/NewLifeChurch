"use client";
import { useEffect, useState } from "react";
import { Comp, Hz, Scene } from "@/components/art";
import { Bar, Loading, ReviewCard, starter, useRole } from "@/components/ui";
import { companion, level, md } from "@/game/rules";
import { beep } from "@/game/sound";
import type { ParentState } from "@/game/types";

export default function ParentPage() {
  const { state: s, act, busy, toast, say } = useRole<ParentState>("parent");
  const [id, setId] = useState(""), [joy, setJoy] = useState("");
  useEffect(() => { if (!joy) return; const t = setTimeout(() => setJoy(""), 2600); return () => clearTimeout(t); }, [joy]);
  if (!s) return <Loading toast={toast} />;
  const k = s.kids.find((x) => x.id === id) || s.kids[0];
  if (!k) return <div id="app"><Bar title="빛 친구" role="parent" /><main><p>연결된 아이가 없어요. 선생님께 물어봐 주세요.</p></main></div>;
  const mine = s.quests.filter((q) => q.kidId === k.id), wait = mine.filter((q) => q.status === "wait"), done = mine.filter((q) => q.status === "ok").slice(0, 6);
  async function review(quest: string, ok: boolean, cheer: string) {
    const lv = level(k.xp), r = await act<{ gain: number }>("review", { quest, ok, cheer });
    if (!r) return;
    if (!ok) return say("다시 해보자고 전했어요.");
    beep([523, 659, 784, 1047]);
    setJoy(`${k.name}에게 빛의 조각 ${r.gain}개를 전했어요!${level(k.xp + r.gain) > lv ? ` 레벨 ${lv + 1}이 됐어요!` : ""}`);
  }
  return (
    <div id="app"><Bar title={`${k.name}의 빛 친구`} role="parent" /><main>
      {s.kids.length > 1 && <div className="chips" style={{ marginTop: 0 }}>{s.kids.map((x) => { const n = s.quests.filter((q) => q.kidId === x.id && q.status === "wait").length; return <button key={x.id} aria-pressed={x.id === k.id} onClick={() => setId(x.id)}>{x.name}{n ? ` (확인 ${n})` : ""}</button>; })}</div>}
      <div className="scene room" style={{ height: 260 }}><Scene /><div className="bub">{joy || (wait.length ? `확인할 퀘스트가 ${wait.length}개 있어요.` : "지금은 확인할 퀘스트가 없어요.")}</div>
        <div className="me" style={{ width: 170 }}><Hz e={k.job ? k.e : { ...starter("knight"), wep: 0 }} cls={joy ? "joy" : ""} /></div><div className="co" style={{ left: "calc(50% + 78px)", width: 100 }}><Comp l={companion(k.days)} /></div></div>
      {wait.map((q) => <ReviewCard key={q.id} q={q} name={k.name} date={md(q.day)} busy={busy} send={(ok, c) => review(q.id, ok, c)} />)}
      {done.length > 0 && <div className="card"><h3>최근에 함께한 일</h3>{done.map((q) => <p key={q.id}>{md(q.day)}, {q.kind === "qt" ? "QT" : q.ref}{q.cheer && `: “${q.cheer}”`}</p>)}</div>}
      <p className="note" style={{ marginTop: 12 }}>3일 동안 확인하지 못한 퀘스트는 선생님이 대신 확인해 줘요. 이 화면은 한 시간이 지나면 저절로 로그아웃돼요.</p>
    </main>{toast}</div>
  );
}
