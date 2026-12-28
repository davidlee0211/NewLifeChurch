"use client";
import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Boss, Hero, Scene } from "@/components/art";
import { Fight, Quiz } from "@/components/Battle";
import { Bar, JobPick, Loading, Modal, ReviewCard, starter, Stats, Tabs, useRole, type Act } from "@/components/ui";
import { BS } from "@/game/art";
import { addDays, checkWeekly, GAIN, JOB, level, md, nameKey, WEEKDAYS, DEFAULT_ASK, type BattleState, type Job, type Weekly } from "@/game/rules";
import { beep } from "@/game/sound";
import type { Codes, TeacherKid, TeacherState } from "@/game/types";

type P = { s: TeacherState; act: Act; busy: boolean; tell: (t: string) => void };
const face = (k: TeacherKid) => (k.job ? k.e : { ...starter("knight"), ...k.e, wep: 0 });
/** 이름이 같은 아이는 김하늘(2)처럼 구분 */
const label = (s: TeacherState, k: TeacherKid) => { const same = s.kids.filter((x) => nameKey(x.name) === nameKey(k.name)), i = same.indexOf(k); return i > 0 ? `${k.name}(${i + 1})` : k.name; };

export default function TeacherPage() {
  const { state: s, act, busy, toast, say: tell } = useRole<TeacherState>("teacher");
  const [tab, setTab] = useState<"boss" | "att" | "kids" | "word" | "more">("boss");
  const [view, setView] = useState<null | "fight" | { stage: number; kids: TeacherKid[] }>(null), [won, setWon] = useState<null | Won>(null);
  if (!s) return <Loading toast={toast} />;
  const weekly = s.weekly[s.week], id = s.battle?.id;
  if (view === "fight" && s.battle) {
    const b = s.battle.state;
    return <div id="app"><Fight key={id} initial={b} weekly={weekly} leave={() => { act("state"); setView(null); }}
      save={async (x: BattleState) => { await act("battleSave", { id, state: { hp: x.hp, i: x.i, r: x.r, sh: x.sh, p: x.p.map((f) => f.hp) } }); }}
      end={async () => { if (await act("battleEnd", { id })) setView(null); }}
      win={async () => {
        const r = await act<{ gain: number; first: boolean }>("battleWin", { id });
        if (!r) return false;
        const before = new Map(s.kids.map((k) => [k.id, k]));
        setWon({ ...r, stage: b.b, p: b.p, up: b.p.flatMap((f) => { const xp = before.get(f.id)?.xp ?? 0; return level(xp + r.gain) > level(xp) ? [`${f.name} ${level(xp + r.gain)}`] : []; }) });
        beep([523, 659, 784, 1047, 1319, 1568]); setView(null); return true;
      }} />{toast}</div>;
  }
  if (view && view !== "fight") return <div id="app"><Quiz stage={view.stage} kids={view.kids} weekly={weekly} busy={busy} exit={() => setView(null)}
    start={async (correct) => { if (await act("battleStart", { stage: view.stage, kids: view.kids.map((k) => k.id), correct })) { beep([262, 330, 392, 523]); setView("fight"); } }} />{toast}</div>;
  const p: P = { s, act, busy, tell };
  return (
    <div id="app"><Bar title={s.church.name} role="teacher"><span className="gem">{s.me.name} 선생님</span></Bar>
      <Tabs list={[["boss", "보스전"], ["att", `출석과 승인${s.pending.length ? ` (${s.pending.length})` : ""}`], ["kids", "아이들"], ["word", "말씀과 문제"], ["more", "설정"]]} now={tab} go={setTab} />
      <main>{tab === "boss" ? <Lobby {...p} resume={() => setView("fight")} quiz={(stage, kids) => setView({ stage, kids })} /> : tab === "att" ? <Attend {...p} /> : tab === "kids" ? <Kids {...p} /> : tab === "word" ? <Word {...p} /> : <More {...p} />}</main>
      {won && <Modal onClose={() => setWon(null)}><div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 4 }}>{won.p.map((f) => <div key={f.id} style={{ width: won.p.length > 6 ? 88 : 120 }}><Hero e={f.e} cls="joy" /></div>)}</div>
        <h2>{BS[won.stage][0]}, 물리쳤어요!</h2><p className="big">모두에게 빛의 조각과 경험치 {won.gain}!</p>
        {won.first && <p>{won.stage < 9 ? `${won.stage + 2}단계 ${BS[won.stage + 1][0]}에 도전할 수 있어요.` : "열 단계를 모두 깼어요! 왕국에 빛이 돌아왔어요."}</p>}{won.up.length > 0 && <p>레벨이 올랐어요: {won.up.join(", ")}</p>}
        <div className="row" style={{ marginTop: 14 }}><button className="go" onClick={() => setWon(null)}>좋아요</button></div></Modal>}
      {toast}</div>
  );
}
type Won = { gain: number; first: boolean; stage: number; p: BattleState["p"]; up: string[] };

function Lobby({ s, act, busy, resume, quiz }: P & { resume: () => void; quiz: (stage: number, kids: TeacherKid[]) => void }) {
  const top = Math.min(s.church.stage, 9), [picked, setStage] = useState<number | null>(null), stage = Math.min(picked ?? top, top);
  const [go, setGo] = useState<Set<string> | null>(null), [job, setJob] = useState<TeacherKid | null>(null);
  const here = s.kids.filter((k) => k.att), on = go ?? new Set((here.length ? here : s.kids).filter((k) => k.job).map((k) => k.id)), team = s.kids.filter((k) => k.job && on.has(k.id));
  const toggle = (k: TeacherKid) => { if (!k.job) return setJob(k); const n = new Set(on); if (n.has(k.id)) n.delete(k.id); else n.add(k.id); setGo(n); };
  return <>
    {s.battle && <div className="card row" style={{ margin: "0 0 14px", justifyContent: "space-between" }}><b className="j" style={{ fontSize: 21 }}>진행하던 보스전이 있어요.</b><button className="go" onClick={resume}>이어서 하기</button></div>}
    <div className="stages">{BS.map((x, i) => <button key={x[0]} aria-pressed={i === stage} disabled={i > top} aria-label={`${i + 1}단계 ${i > top ? "잠김" : x[0]}`} onClick={() => setStage(i)}><Boss i={i} />{i + 1}단계</button>)}</div>
    <div className="shop" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,340px),1fr))" }}><div className="scene"><Scene t={BS[stage][2]} /><Boss i={stage} /></div><div>
      <h2 style={{ fontSize: 34 }}>{stage + 1}단계 {BS[stage][0]}</h2>
      <p>{s.church.stage > 9 ? "열 단계를 모두 깼어요! 원하는 보스에 다시 도전해 보세요." : stage < top ? "이미 깬 단계예요. 다시 이기면 20개를 받아요." : "이기면 다음 단계가 열리고 모두 50개를 받아요."}</p>
      <h3 style={{ marginTop: 14 }}>오늘 함께할 친구 {team.length}명</h3>
      <div className="chips">{s.kids.length ? s.kids.map((k) => <button key={k.id} aria-pressed={!!k.job && on.has(k.id)} onClick={() => toggle(k)}>{label(s, k)}{!k.job && " (직업 고르기)"}</button>) : "아이들 탭에서 아이를 먼저 만들어 주세요."}</div>
      <button className="go" disabled={!team.length || busy} style={{ fontSize: 25, width: "100%", minHeight: 62 }} onClick={() => quiz(stage, team)}>준비 퀴즈 시작</button>
      {s.battle && <p className="note" style={{ marginTop: 8 }}>새로 시작하면 진행하던 보스전은 지워져요.</p>}
    </div></div>
    {job && <JobModal k={job} act={act} busy={busy} close={() => setJob(null)} done={() => { if (go) setGo(new Set(go).add(job.id)); }} />}
  </>;
}
function JobModal({ k, act, busy, close, done }: { k: TeacherKid; act: Act; busy: boolean; close: () => void; done?: () => void }) {
  const [j, setJ] = useState<Job | null>(k.job);
  return <Modal onClose={close}><h2>{k.name}의 직업</h2><p style={{ marginBottom: 12 }}>기술 단계는 직업마다 따로 쌓이고, 언제든 바꿀 수 있어요.</p><JobPick now={j} pick={setJ} skills={k.skills} />
    <div className="row" style={{ marginTop: 14 }}><button className="go" disabled={!j || j === k.job || busy} onClick={async () => { if (await act("job", { kid: k.id, job: j })) { done?.(); close(); } }}>정하기</button><button onClick={close}>닫기</button></div></Modal>;
}

function Attend({ s, act, busy, tell }: P) {
  const name = (id: string) => s.kids.find((k) => k.id === id)?.name || "";
  return <>
    <h2>{md(s.week)} 주일 출석, {s.kids.filter((k) => k.att).length}명</h2><p className="note">이름을 누르면 출석이 되고 빛의 조각 {GAIN.attendance}개를 받아요. 한 번 더 누르면 취소돼요.</p>
    <div className="chips">{s.kids.length ? s.kids.map((k) => <button key={k.id} aria-pressed={k.att} disabled={busy} onClick={async () => { if ((await act("attend", { kid: k.id, on: !k.att })) && !k.att) beep([523, 784]); }}>{label(s, k)}{k.att && " 출석"}</button>) : "아이들 탭에서 아이를 먼저 만들어 주세요."}</div>
    <h2 style={{ marginTop: 22 }}>선생님이 확인할 퀘스트</h2><p className="note">3일이 지난 퀘스트와, 선생님이 빛 친구인 아이의 퀘스트가 여기로 와요.</p>
    {s.pending.length ? s.pending.map((q) => <ReviewCard key={q.id} q={q} name={name(q.kidId)} date={md(q.day)} busy={busy} send={async (ok, cheer) => { const r = await act<{ gain: number }>("review", { quest: q.id, ok, cheer }); if (r && ok) { beep([523, 659, 784, 1047]); tell(`${name(q.kidId)}에게 빛의 조각 ${r.gain}개를 전했어요!`); } }} />) : <p style={{ marginTop: 10 }}>넘어온 퀘스트가 없어요.</p>}
  </>;
}

type SlipList = { kind: "kid" | "parent"; list: { id: string; name: string; code: string }[] };
/** 코드 안내문 출력. 아이용과 부모용은 언제나 따로 */
function Slips({ s, slips, done }: { s: TeacherState; slips: SlipList; done: () => void }) {
  useEffect(() => { const t = setTimeout(() => { window.print(); done(); }, 150); return () => clearTimeout(t); }, [done]);
  const kid = slips.kind === "kid";
  return createPortal(<div id="print">{slips.list.map((x) => <div className="slip" key={x.id}><b>{kid ? `${x.name}의 모험 코드` : `${x.name} 부모님께`}</b><p>{location.host}/c/{s.church.code}</p><p>교회 코드: {s.church.code}</p><p>이름: {x.name}</p><p>{kid ? "아이 코드" : "부모 코드"}</p><p className="n">{x.code}</p>{!kid && <p>아이 이름과 이 코드로 들어와 퀘스트를 확인하고 응원해 주세요. 아이에게는 알려 주지 마세요.</p>}</div>)}</div>, document.body);
}

function Kids({ s, act, busy, tell }: P) {
  const [find, setFind] = useState(""), [open, setOpen] = useState(""), [all, setAll] = useState<Codes | null>(null), [slips, setSlips] = useState<SlipList | null>(null), [stop] = useState(() => () => setSlips(null));
  const [name, setName] = useState(""), [sib, setSib] = useState("");
  const codes = async () => (await act<{ codes: Codes }>("codes"))?.codes ?? null;
  const print = (kind: "kid" | "parent", c: Codes, ks: TeacherKid[]) => setSlips({ kind, list: ks.filter((k) => c[k.id]).map((k) => ({ id: k.id, name: k.name, code: c[k.id][kind] })) });
  async function add(e: FormEvent) {
    e.preventDefault();
    const r = await act<{ id: string }>("addKid", { name, sibling: sib || null });
    if (r) { beep([523, 659, 784]); setName(""); setSib(""); setOpen(r.id); }
  }
  const k = s.kids.find((x) => x.id === open);
  return <>
    <form className="card" style={{ marginTop: 0 }} onSubmit={add}><h3>아이 만들기</h3><div className="row" style={{ alignItems: "end" }}>
      <div style={{ flex: "1 1 180px" }}><label htmlFor="nm">이름</label><input id="nm" required maxLength={12} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div style={{ flex: "1 1 180px" }}><label htmlFor="sb">형제자매 (부모 코드를 같이 써요)</label><select id="sb" value={sib} onChange={(e) => setSib(e.target.value)}><option value="">없음</option>{s.kids.map((x) => <option key={x.id} value={x.id}>{label(s, x)}</option>)}</select></div>
      <button className="go" disabled={busy}>만들기</button></div><p className="note" style={{ marginTop: 8 }}>아이 코드와 부모 코드가 저절로 만들어져요. 직업은 아이가 처음 들어올 때 골라요.</p></form>
    <div className="row" style={{ margin: "18px 0 10px" }}><h2 style={{ marginRight: "auto" }}>아이들 {s.kids.length}명</h2>
      {s.kids.length > 6 && <input aria-label="이름으로 찾기" placeholder="이름으로 찾기" style={{ width: 180 }} value={find} onChange={(e) => setFind(e.target.value)} />}
      {s.kids.length > 0 && <button disabled={busy} onClick={async () => setAll(await codes())}>전체 코드 보기</button>}</div>
    <div className="kids">{s.kids.filter((x) => nameKey(x.name).includes(nameKey(find))).map((x) => <div className="kid" key={x.id}><button className="open" onClick={() => setOpen(x.id)}><Hero e={face(x)} /><h3>{label(s, x)}</h3><span className="note">{x.job ? `${JOB[x.job].n}, 레벨 ${level(x.xp)}, 기술 ${x.skills[x.job]}단계` : "직업을 아직 안 골랐어요"}<br />빛의 조각 {x.gems}개</span><br />{x.att && <span className="pill ok">이번 주 출석</span>}</button></div>)}</div>
    {k && <KidModal key={k.id} s={s} k={k} act={act} busy={busy} tell={tell} codes={codes} print={print} close={() => setOpen("")} />}
    {all && <Modal onClose={() => setAll(null)}><h2>전체 코드</h2><p className="note">부모 코드가 보이니 큰 화면에서는 열지 마세요.</p><table className="codes"><thead><tr><th>이름</th><th>아이 코드</th><th>부모 코드</th></tr></thead><tbody>{s.kids.map((x) => <tr key={x.id}><td>{label(s, x)}</td><td>{all[x.id]?.kid}</td><td>{all[x.id]?.parent}</td></tr>)}</tbody></table>
      <div className="row"><button onClick={() => print("kid", all, s.kids)}>아이용 안내문 출력</button><button onClick={() => print("parent", all, s.kids)}>부모용 안내문 출력</button><button className="go" onClick={() => setAll(null)}>닫기</button></div></Modal>}
    {slips && <Slips s={s} slips={slips} done={stop} />}
  </>;
}

function KidModal({ s, k, act, busy, tell, codes, print, close }: P & { k: TeacherKid; codes: () => Promise<Codes | null>; print: (kind: "kid" | "parent", c: Codes, ks: TeacherKid[]) => void; close: () => void }) {
  const [c, setC] = useState<Codes | null>(null), [see, setSee] = useState({ kid: false, parent: false }), [name, setName] = useState(k.name), [job, setJob] = useState(false), [sure, setSure] = useState("");
  const show = async (w: "kid" | "parent") => { if (see[w]) return setSee({ ...see, [w]: false }); const v = c ?? (await codes()); if (v) { setC(v); setSee({ ...see, [w]: true }); } };
  const again = async (w: "kid" | "parent") => { if (sure !== w) return setSure(w); setSure(""); if (await act("reissue", { kid: k.id, who: w })) { setC(await codes()); setSee({ ...see, [w]: true }); tell("새 코드를 만들었어요. 이전 코드로는 들어올 수 없어요."); } };
  const slip = async (w: "kid" | "parent") => { const v = c ?? (await codes()); if (v) print(w, v, [k]); };
  const code = (w: "kid" | "parent", t: string) => <div className="card"><div className="row"><b style={{ minWidth: 84 }}>{t}</b><span className="code">{see[w] && c?.[k.id] ? c[k.id][w] : w === "kid" ? "****" : "******"}</span></div>
    <div className="row" style={{ marginTop: 8 }}><button onClick={() => show(w)}>{see[w] ? "가리기" : "보기"}</button><button onClick={() => slip(w)}>안내문 출력</button><button disabled={busy} onClick={() => again(w)}>{sure === w ? "정말 바꿀까요?" : "새로 발급"}</button></div>
    {w === "parent" && k.siblings.length > 0 && <p className="note" style={{ marginTop: 6 }}>{k.siblings.map((i) => s.kids.find((x) => x.id === i)?.name).join(", ")}와(과) 함께 써요. 새로 발급하면 모두 바뀌어요.</p>}</div>;
  if (job) return <JobModal k={k} act={act} busy={busy} close={() => setJob(false)} />;
  return <Modal onClose={close}>
    <div className="row"><div style={{ width: 110 }}><Hero e={face(k)} /></div><div><h2>{label(s, k)}</h2><p>{k.job ? `${JOB[k.job].n}, 레벨 ${level(k.xp)}, 기술 ${k.skills[k.job]}단계` : "직업을 아직 안 골랐어요"}</p><p>빛의 조각 {k.gems}개, 함께한 날 {k.days}일</p><Stats k={k} /></div></div>
    {code("kid", "아이 코드")}{code("parent", "부모 코드")}
    <div className="card"><label htmlFor="rn" style={{ marginTop: 0 }}>이름</label><div className="row" style={{ flexWrap: "nowrap" }}><input id="rn" maxLength={12} value={name} onChange={(e) => setName(e.target.value)} /><button style={{ flex: "none" }} disabled={busy || !name.trim() || name.trim() === k.name} onClick={async () => { if (await act("rename", { kid: k.id, name })) tell("이름을 바꿨어요."); }}>바꾸기</button></div>
      <label htmlFor="sl">형제자매</label><select id="sl" value={k.siblings[0] || ""} disabled={busy} onChange={async (e) => { if (await act("sibling", { kid: k.id, sibling: e.target.value || null })) { setC(null); setSee({ kid: false, parent: false }); tell("부모 코드가 바뀌었어요. 다시 확인해 주세요."); } }}><option value="">없음 (부모 코드를 따로 써요)</option>{s.kids.filter((x) => x.id !== k.id).map((x) => <option key={x.id} value={x.id}>{label(s, x)}</option>)}</select>
      <div className="row" style={{ marginTop: 14 }}><button onClick={() => setJob(true)}>직업 바꾸기</button><button aria-pressed={k.teacherGuardian} disabled={busy} onClick={() => act("teacherGuardian", { kid: k.id, on: !k.teacherGuardian })}>{k.teacherGuardian ? "빛 친구: 선생님" : "빛 친구: 부모님"}</button></div></div>
    <div className="row" style={{ marginTop: 14 }}><button className="go" onClick={close}>닫기</button><button disabled={busy} onClick={async () => { if (sure !== "del") return setSure("del"); if (await act("delKid", { kid: k.id })) { tell("지웠어요."); close(); } }}>{sure === "del" ? "정말 지우기 (되돌릴 수 없어요)" : "아이 지우기"}</button></div>
  </Modal>;
}

function Word({ s, act, busy, tell }: P) {
  const next = addDays(s.week, 7), [week, setWeek] = useState(s.week);
  return <><h2>말씀과 문제</h2><div className="chips"><button aria-pressed={week === s.week} onClick={() => setWeek(s.week)}>이번 주 ({md(s.week)} 주일)</button><button aria-pressed={week === next} onClick={() => setWeek(next)}>다음 주 ({md(next)} 주일)</button></div><WordForm key={week} week={week} su={s.church.su} act={act} data={s.weekly[week] ?? s.weekly[s.week]} busy={busy} save={async (data) => { if (await act("weekly", { week, data })) tell("저장했어요."); }} /></>;
}
function WordForm({ week, data, busy, save, su, act }: { week: string; su: boolean; act: Act; data: Weekly; busy: boolean; save: (w: Weekly) => void }) {
  const [v, setV] = useState(data), [err, setErr] = useState(""), [refs, setRefs] = useState<string[] | null>(null);
  useEffect(() => { if (su) act<{ refs?: string[] }>("suWeek", { week }).then((r) => setRefs(r?.refs ?? [])); }, [su, act, week]);
  // 끄면 매일성경 본문을 채워 두고 고치게 하고, 켜면 본문 칸을 비워 자동으로 나오게 한다
  const setAuto = (auto: boolean) => setV({ ...v, auto, verses: auto ? "" : v.verses, qts: v.qts.map((q, i) => ({ ...q, qt: auto ? "" : q.qt || refs?.[i] || "" })) });
  const day = (i: number, x: Partial<Weekly["qts"][number]>) => setV({ ...v, qts: v.qts.map((q, n) => (n === i ? { ...q, ...x } : q)) });
  const t = (k: Exclude<keyof Weekly, "qts" | "auto">, l: string, rows = 0) => <><label htmlFor={k}>{l}</label>{rows ? <textarea id={k} rows={rows} spellCheck={false} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /> : <input id={k} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}</>;
  return <div className="card"><h3>QT (월요일부터 금요일까지)</h3>{su && <label className="check"><input type="checkbox" checked={!!v.auto} onChange={(e) => setAuto(e.target.checked)} /> 성서유니온 매일성경 자동으로 쓰기</label>}
    <p className="note">{v.auto ? "매일 그날의 본문과 어린이 큐티가 저절로 나와요. 다른 본문을 쓰고 싶은 요일만 적고 저장하세요." : "본문을 비워 두면 그날은 QT가 없어요."} 질문을 비워 두면 “{DEFAULT_ASK}”가 나와요.</p>
    {v.qts.map((q, i) => <div className="qtday" key={i}><b>{WEEKDAYS[i]} <small>{md(addDays(week, i - 6))}</small></b>
      <input aria-label={`${WEEKDAYS[i]}요일 QT 본문`} placeholder={v.auto ? (!refs ? "찾는 중이에요" : refs[i] ? `자동: ${refs[i]}` : "자동: 그날의 매일성경") : "본문 (예: 요한복음 3:16-17)"} maxLength={100} value={q.qt} onChange={(e) => day(i, { qt: e.target.value })} />
      <input aria-label={`${WEEKDAYS[i]}요일 QT 질문`} placeholder="질문 (안 적어도 돼요)" maxLength={300} value={q.ask} onChange={(e) => day(i, { ask: e.target.value })} /></div>)}
    <h3 style={{ marginTop: 22 }}>암송과 보스전</h3>{v.auto && <p className="note">암송은 매일 큐티의 “세 번 읽기” 문장이 저절로 나와요.</p>}{t("verses", v.auto ? "더 외울 구절 (안 적어도 돼요), 한 줄에 하나씩: 장절 | 구절" : "암송 구절, 한 줄에 하나씩: 장절 | 구절", 4)}{t("sref", "마지막에 외칠 말씀의 장절")}{t("shout", "마지막에 외칠 말씀")}{t("quiz", "보스전 퀴즈, 한 줄에 하나씩: 문제 | 정답 | 오답 | 오답 | 오답", 9)}
    <p className="note">5문제 이상 넣어 주세요. 보기 앞에 그림 이모지를 붙이면 크게 보여요. 새로 저장하지 않으면 지난주 내용이 그대로 이어져요.</p><p className="err" role="alert">{err}</p>
    <button className="go" disabled={busy} style={{ marginTop: 10 }} onClick={() => { setErr(""); try { checkWeekly(v); save(v); } catch (e) { setErr((e as Error).message); } }}>저장</button></div>;
}

function More({ s, act, busy, tell }: P) {
  const empty = { name: "", loginId: "", password: "" }, [t, setT] = useState(empty), [pw, setPw] = useState({ old: "", password: "" }), [sure, setSure] = useState("");
  return <>
    <div className="card" style={{ marginTop: 0 }}><h3>우리 교회 주소</h3><p className="j" style={{ fontSize: 22, overflowWrap: "anywhere" }}>{location.host}/c/{s.church.code}</p><p className="note">이 주소로 들어오면 교회 코드가 미리 채워져요. 교회 코드는 {s.church.code}예요.</p></div>
    <div className="card"><h3>선생님</h3>{s.teachers.map((x) => <div className="row" key={x.id} style={{ marginTop: 6 }}><span>{x.name} ({x.loginId}){x.owner && ", 교회를 만든 선생님"}</span>{s.me.owner && !x.owner && <button style={{ fontSize: 16 }} disabled={busy} onClick={async () => { if (sure !== x.id) return setSure(x.id); setSure(""); if (await act("delTeacher", { teacher: x.id })) tell("지웠어요."); }}>{sure === x.id ? "정말 지우기" : "지우기"}</button>}</div>)}
      {s.me.owner && <form onSubmit={async (e) => { e.preventDefault(); if (await act("addTeacher", t)) { setT(empty); tell("선생님을 추가했어요."); } }}><label htmlFor="tn">새 선생님 이름</label><input id="tn" required maxLength={20} value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /><label htmlFor="ti">아이디 (영문으로 시작)</label><input id="ti" required maxLength={20} autoCapitalize="none" autoComplete="off" value={t.loginId} onChange={(e) => setT({ ...t, loginId: e.target.value })} /><label htmlFor="tp">비밀번호 (8자 이상)</label><input id="tp" required type="password" autoComplete="new-password" value={t.password} onChange={(e) => setT({ ...t, password: e.target.value })} /><button className="go" disabled={busy} style={{ marginTop: 14 }}>선생님 추가</button></form>}</div>
    <form className="card" onSubmit={async (e) => { e.preventDefault(); if (await act("password", pw)) { setPw({ old: "", password: "" }); tell("비밀번호를 바꿨어요."); } }}><h3>내 비밀번호 바꾸기</h3><label htmlFor="po">지금 비밀번호</label><input id="po" required type="password" autoComplete="current-password" value={pw.old} onChange={(e) => setPw({ ...pw, old: e.target.value })} /><label htmlFor="pn">새 비밀번호 (8자 이상)</label><input id="pn" required type="password" autoComplete="new-password" value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} /><button className="go" disabled={busy} style={{ marginTop: 14 }}>바꾸기</button></form>
  </>;
}
