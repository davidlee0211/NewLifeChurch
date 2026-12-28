"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent, type MouseEvent } from "react";
import type { Equip } from "@/game/rules";
import { Comp, Hz, Scene } from "./art";
import { post } from "./ui";

const E = (o: Partial<Equip>): Equip => ({ skin: 0, hair: 0, hc: 0, eye: 0, hat: 0, body: 0, wep: 0, shd: 0, cape: 0, foot: 0, ...o });
const LINE = [E({ hat: 6, body: 4, wep: 6, shd: 3, cape: 1, foot: 2 }), E({ hair: 1, hc: 2, eye: 2, hat: 3, body: 1, cape: 2, wep: 7 }), E({ skin: 2, hair: 2, hc: 1, hat: 4, body: 2, wep: 5 })];
type Left = { kid?: string; parent?: boolean; teacher?: string };

export default function Login({ code, asTeacher = false, made = false }: { code?: string; asTeacher?: boolean; made?: boolean }) {
  const [teacher, setTeacher] = useState(asTeacher), [church, setChurch] = useState(code || ""), [a, setA] = useState(""), [b, setB] = useState("");
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), [left, setLeft] = useState<Left>({});
  useEffect(() => {
    if (!code) try { setChurch(localStorage.getItem("church") || ""); } catch {}
    post<Left>("auth/sessions").then(setLeft).catch(() => {});
  }, [code]);
  function swap(e: MouseEvent) {
    e.preventDefault(); setTeacher(!teacher); setErr(""); setA(""); setB("");
    // 바뀐 것이 눈에 띄게 적을 칸을 선택한다. 휴대폰은 자판이 올라와 화면을 가리므로 제외.
    if (matchMedia("(pointer: fine)").matches) document.getElementById(church ? "a" : "church")?.focus();
  }
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      const r = await post<{ to: string }>(teacher ? "auth/teacher" : "auth/login", teacher ? { church, loginId: a, password: b } : { church, name: a, code: b });
      try { localStorage.setItem("church", church.trim().toLowerCase()); } catch {}
      location.href = r.to;
    } catch (x) { setErr((x as Error).message); setBusy(false); }
  }
  return (
    <div id="app">
      <section className="scene hero0"><Scene /><h1>빛의 왕국 원정대</h1>
        <div className="lineup">{LINE.map((e, i) => <Hz key={i} e={e} />)}<div style={{ maxWidth: 84, marginBottom: 90 }}><Comp l={3} /></div></div>
      </section>
      <main className="login">
        {(left.kid || left.parent || left.teacher) && <div className="row" style={{ marginBottom: 14 }}>
          {left.kid && <button className="ok" onClick={() => (location.href = "/kid")}>{left.kid}, 이어서 모험하기</button>}
          {left.parent && <button className="ok" onClick={() => (location.href = "/parent")}>빛 친구 화면으로</button>}
          {left.teacher && <button className="ok" onClick={() => (location.href = "/teacher")}>{left.teacher} 선생님 화면으로</button>}
        </div>}
        <form className="card" onSubmit={submit}>
          <h2>{teacher ? "선생님 로그인" : "모험을 시작해요"}</h2>
          {made && teacher && <p role="status" className="made">교회가 만들어졌어요! 방금 정한 아이디와 비밀번호로 로그인해 주세요.</p>}
          <label htmlFor="church">교회 코드</label><input id="church" required maxLength={20} autoCapitalize="none" autoComplete="off" value={church} onChange={(e) => setChurch(e.target.value)} />
          <label htmlFor="a">{teacher ? "아이디" : "아이 이름"}</label><input id="a" required maxLength={20} autoCapitalize="none" autoComplete={teacher ? "username" : "off"} value={a} onChange={(e) => setA(e.target.value)} />
          <label htmlFor="b">{teacher ? "비밀번호" : "코드"}</label>
          <input id="b" required key={teacher ? "pw" : "code"} type={teacher ? "password" : "text"} inputMode={teacher ? undefined : "numeric"} maxLength={teacher ? 100 : 6} className={teacher ? "" : "code"} autoComplete={teacher ? "current-password" : "off"} value={b} onChange={(e) => setB(e.target.value)} />
          {!teacher && <p className="note" style={{ marginTop: 6 }}>부모님도 아이 이름을 적고, 부모 코드를 넣어 주세요.</p>}
          <p className="err" role="alert" style={{ marginTop: 8 }}>{err}</p>
          <button className="go" disabled={busy}>들어가기</button>
        </form>
        <div className="under">
          {/* 진짜 링크라서 화면이 다 준비되기 전에 눌러도 바뀐다 */}
          <a className="btn" href={teacher ? "?" : "?teacher=1"} onClick={swap}>{teacher ? "아이·부모님 로그인" : "선생님 로그인"}</a>
          <Link className="btn" href="/register">새 교회 만들기</Link>
        </div>
      </main>
    </div>
  );
}
