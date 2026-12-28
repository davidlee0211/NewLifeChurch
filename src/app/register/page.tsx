"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { post } from "@/components/ui";

const F: [string, string, string, string?][] = [
  ["churchName", "교회 이름", "예: 새생명교회"], ["church", "교회 코드 (영문과 숫자, 로그인할 때 써요)", "예: newlife"],
  ["name", "선생님 이름", ""], ["loginId", "선생님 아이디 (영문으로 시작)", ""], ["password", "비밀번호 (8자 이상)", "", "password"], ["again", "비밀번호 한 번 더", "", "password"],
];
export default function Register() {
  const [v, setV] = useState<Record<string, string>>({}), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr("");
    if (v.password !== v.again) return setErr("비밀번호가 서로 달라요.");
    setBusy(true);
    try {
      const r = await post<{ to: string }>("auth/register", { ...v, tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
      try { localStorage.setItem("church", v.church.trim().toLowerCase()); } catch {}
      location.href = r.to;
    } catch (x) { setErr((x as Error).message); setBusy(false); }
  }
  return (
    <div id="app"><main className="login">
      <form className="card" onSubmit={submit}>
        <h2>새 교회 만들기</h2><p className="note">교회와 첫 선생님 계정이 함께 만들어져요.</p>
        {F.map(([k, label, ph, type]) => <div key={k}><label htmlFor={k}>{label}</label>
          <input id={k} required type={type || "text"} placeholder={ph} maxLength={type ? 100 : 40} autoCapitalize="none" autoComplete={type ? "new-password" : k === "loginId" ? "username" : "off"} value={v[k] || ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></div>)}
        <p className="err" role="alert" style={{ marginTop: 8 }}>{err}</p>
        <button className="go" disabled={busy}>만들기</button>
      </form>
      <Link className="btn" href="/" style={{ width: "100%", marginTop: 12 }}>로그인으로 돌아가기</Link>
    </main></div>
  );
}
