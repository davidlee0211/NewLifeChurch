"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Bar, Loading, post, useRole } from "@/components/ui";
import type { SuperState } from "@/server/super";

export default function Page() {
  const [on, setOn] = useState<boolean | null>(null), [a, setA] = useState(""), [b, setB] = useState(""), [err, setErr] = useState("");
  useEffect(() => { post<{ super: boolean }>("auth/sessions").then((r) => setOn(r.super)).catch(() => setOn(false)); }, []);
  if (on === null) return <Loading toast={null} />;
  if (on) return <List />;
  return <div id="app"><main className="login"><form className="card" onSubmit={async (e: FormEvent) => { e.preventDefault(); try { await post("auth/super", { a, b }); setOn(true); } catch (x) { setErr((x as Error).message); } }}><h2>전체 관리</h2><label htmlFor="a">코드 1</label><input id="a" required autoComplete="off" value={a} onChange={(e) => setA(e.target.value)} /><label htmlFor="b">코드 2</label><input id="b" type="password" required autoComplete="off" value={b} onChange={(e) => setB(e.target.value)} /><p className="err" role="alert">{err}</p><button className="go">들어가기</button></form></main></div>;
}
function List() {
  const { state: s, act, busy, toast } = useRole<SuperState>("super"), [sure, setSure] = useState(""), [typed, setTyped] = useState("");
  if (!s) return <Loading toast={toast} />;
  return <div id="app"><Bar title="전체 관리" role="super" /><main><h2>교회 {s.churches.length}곳</h2>{s.churches.map((c) => <div className="card" key={c.id}><h3>{c.name}</h3><p>코드 {c.code}, 아이 {c.kids}명, 선생님 {c.teachers}명, 보스 {Math.min(c.stage + 1, 10)}단계, {c.at}에 만듦</p>
    {sure === c.id ? <><label htmlFor="del">아이들 기록까지 모두 지워져요. 지우려면 교회 코드 {c.code}를 적어 주세요.</label><input id="del" value={typed} onChange={(e) => setTyped(e.target.value)} /><div className="row" style={{ marginTop: 10 }}><button className="go" disabled={busy || typed !== c.code} onClick={async () => { if (await act("delChurch", { church: c.id })) setSure(""); }}>정말 지우기</button><button onClick={() => setSure("")}>취소</button></div></> : <button style={{ marginTop: 10 }} onClick={() => { setSure(c.id); setTyped(""); }}>지우기</button>}</div>)}</main>{toast}</div>;
}
