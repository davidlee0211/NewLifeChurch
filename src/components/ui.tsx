"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { attack, defense, JOB, JOBS, level, maxHp, type Equip, type Job } from "@/game/rules";
import type { Kid, Quest } from "@/game/types";
import { Hero } from "./art";

export async function post<T = Record<string, unknown>>(path: string, input: object = {}): Promise<T> {
  let res: Response;
  try { res = await fetch("/api/" + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) }); }
  catch { throw new Error("인터넷 연결을 확인해 주세요."); }
  const json = await res.json().catch(() => ({ error: "잠시 문제가 생겼어요. 다시 해 주세요." }));
  if (!res.ok) throw Object.assign(new Error(json.error), { status: res.status });
  return json;
}

/** 폼 보내기 버튼. 화면이 준비되기 전에 누르면 적은 내용이 사라지므로 그때까지 막아 둔다. */
export function Submit({ busy, children }: { busy: boolean; children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return <button className="go" disabled={!ready || busy}>{ready ? children : "준비하고 있어요"}</button>;
}

export type Act = <R = Record<string, unknown>>(action: string, input?: object) => Promise<R | null>;
/** 역할별 데이터. act()는 성공하면 결과(없으면 {}), 실패하면 알림을 띄우고 null을 돌려준다. */
export function useRole<S>(role: "kid" | "parent" | "teacher" | "super") {
  const [state, setState] = useState<S | null>(null);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const act = useCallback(async (action: string, input: object = {}) => {
    const quiet = action === "state" || action === "battleSave", n = ++seq.current;
    if (!quiet) setBusy(true);
    try {
      const r = await post<{ result?: unknown; state?: S }>(`${role}/${action}`, input);
      if (r.state && n === seq.current) setState(r.state); // 늦게 온 옛 응답은 버린다
      return r.result ?? {};
    } catch (e) {
      if ((e as { status?: number }).status === 401) { location.href = role === "super" ? "/super" : "/"; return null; }
      setToast((e as Error).message);
      return null;
    } finally { if (!quiet) setBusy(false); }
  }, [role]) as Act;
  useEffect(() => {
    act("state");
    const f = () => { if (document.visibilityState === "visible") act("state"); };
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, [act]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3200); return () => clearTimeout(t); }, [toast]);
  return { state, act, busy, say: setToast, toast: <div role="status" aria-live="polite">{toast && <div className="toast">{toast}</div>}</div> };
}
export const Loading = ({ toast }: { toast: ReactNode }) => <div id="app"><p style={{ padding: 24 }}>기록을 불러오는 중이에요.</p>{toast}</div>;

export const Bar = ({ title, role, children }: { title: string; role: string; children?: ReactNode }) => (
  <div className="bar"><h1>{title}</h1>{children}<button onClick={async () => { await post("auth/logout", { role }).catch(() => {}); location.href = "/"; }}>나가기</button></div>
);
export const Tabs = <T extends string>({ list, now, go }: { list: [T, string][]; now: T; go: (t: T) => void }) => (
  <nav>{list.map(([k, n]) => <button key={k} aria-pressed={now === k} onClick={() => go(k)}>{n}</button>)}</nav>
);
export function Modal({ onClose, children }: { onClose?: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => d?.close(); }, []);
  return <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose?.(); }}>{children}</dialog>;
}

const SHOW: Record<Job, Partial<Equip>> = { knight: { hat: 5, body: 3, hair: 0 }, archer: { hat: 3, body: 1, hair: 3 }, healer: { hat: 4, body: 2, hair: 1 } };
export const starter = (job: Job): Equip => ({ skin: 0, hair: 0, hc: 0, eye: 0, hat: 0, body: 0, wep: JOB[job].wep[0], shd: 0, cape: 0, foot: 0 });
export const JobPick = ({ now, pick, skills }: { now: Job | null; pick: (j: Job) => void; skills?: Kid["skills"] }) => (
  <div className="three">{JOBS.map((j) => (
    <button key={j} type="button" className="jobc" aria-pressed={j === now} onClick={() => pick(j)}>
      <Hero e={{ ...starter(j), ...SHOW[j] }} />{JOB[j].n}<small>{skills ? `${JOB[j].s} ${skills[j]}단계` : JOB[j].d}</small>
    </button>))}
  </div>
);
export const Stats = ({ k, style }: { k: Kid; style?: React.CSSProperties }) => k.job && (
  <div className="row" style={{ gap: 6, marginTop: 8, ...style }}>
    <span className="pill">체력 {maxHp(k.job, level(k.xp))}</span><span className="pill">공격력 {attack(k.job, level(k.xp), k.e)}</span><span className="pill">방어력 {defense(k.e)}</span>
  </div>
);

const PRAISE = ["정말 잘했어!", "네 마음이 참 예쁘다", "같이 읽어서 기뻤어", "오늘도 빛이 나는구나"];
/** 승인 카드: 부모님과 선생님이 함께 쓴다 */
/** 큐티 둘째 쪽에서 '세 번 읽기' 문장만 잘라 보여준다 (평일 교재는 늘 같은 자리에 있다) */
export const Cut = ({ src }: { src: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <div className="cut"><img src={src} alt="오늘 외울 문장. 빈칸은 큐티 본문에 있어요." referrerPolicy="no-referrer" /></div>
);
function Recite({ body }: { body: string }) {
  const [passage, src] = body.split("\n");
  return <><p>{passage && <><b>{passage}</b>에서 외운 문장이에요. </>}아이가 외우는 것을 들어 주세요.</p>
    {src && <><Cut src={src} /><p><a href={src.replace("-2.", "-1.")} target="_blank" rel="noreferrer">빈칸에 들어갈 말은 큐티 본문에서 보기</a></p></>}</>;
}
export function ReviewCard({ q, name, date, busy, send }: { q: Quest; name: string; date: string; busy: boolean; send: (ok: boolean, cheer: string) => void }) {
  const [cheer, setCheer] = useState("");
  return (
    <div className="card">
      <h3>{q.kind === "qt" ? "QT" : `암송 ${q.ref}`}</h3><p className="note">{name}, {date}</p>
      {q.kind === "qt" ? <p style={{ fontSize: 20, margin: "6px 0", overflowWrap: "anywhere" }}>“{q.body}”</p> : <Recite body={q.body} />}
      <label htmlFor={"m" + q.id}>응원 한마디</label>
      <input id={"m" + q.id} maxLength={60} placeholder="비워 두어도 괜찮아요" value={cheer} onChange={(e) => setCheer(e.target.value)} />
      <div className="chips">{PRAISE.map((p) => <button key={p} style={{ fontSize: 16 }} onClick={() => setCheer(p)}>{p}</button>)}</div>
      <div className="row"><button className="ok" disabled={busy} onClick={() => send(true, cheer)}>승인하기</button><button disabled={busy} onClick={() => send(false, cheer)}>같이 다시 해보자</button></div>
    </div>
  );
}
