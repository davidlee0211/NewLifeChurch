"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Boss, Hero, Scene } from "@/components/art";
import { Fight, Quiz } from "@/components/Battle";
import { Bar, Copy, Cut, JobPick, Loading, Modal, ReviewCard, starter, Stats, Tabs, useRole, type Act } from "@/components/ui";
import { BS } from "@/game/art";
import { addDays, checkQuiz, GAIN, JOB, level, md, nameKey, QUIZ_MAX, WEEKDAYS, weekdaysOf, type BattleState, type Job, type Quiz as Q } from "@/game/rules";
import { beep } from "@/game/sound";
import type { Codes, DayWord, TeacherKid, TeacherState } from "@/game/types";

type P = { s: TeacherState; act: Act; busy: boolean; tell: (t: string) => void };
const face = (k: TeacherKid) => (k.job ? k.e : { ...starter("knight"), ...k.e, wep: 0 });
/** 이름이 같은 아이는 김하늘(2)처럼 구분 */
const label = (s: TeacherState, k: TeacherKid) => { const same = s.kids.filter((x) => nameKey(x.name) === nameKey(k.name)), i = same.indexOf(k); return i > 0 ? `${k.name}(${i + 1})` : k.name; };

export default function TeacherPage() {
  const { state: s, act, busy, toast, say: tell } = useRole<TeacherState>("teacher");
  const [tab, setTab] = useState<"boss" | "att" | "kids" | "word" | "quiz" | "more">("boss");
  const [again, setAgain] = useState(0), [view, setView] = useState<null | "fight" | { stage: number; kids: TeacherKid[] }>(null), [won, setWon] = useState<null | Won>(null);
  const [draft, setDraft] = useState<Record<string, Q[]>>({}); // 저장하지 않은 퀴즈. 다른 탭에 다녀와도 남게 여기에 둔다
  if (!s) return <Loading toast={toast} />;
  const id = s.battle?.id;
  if (view === "fight" && s.battle) {
    const b = s.battle.state;
    return <div id="app"><Fight key={`${id}-${again}`} initial={b} leave={() => { act("state"); setView(null); }}
      save={async (x: BattleState) => { await act("battleSave", { id, state: { hp: x.hp, i: x.i, r: x.r, sh: x.sh, p: x.p.map((f) => f.hp) } }); }}
      end={async () => { if (await act("battleEnd", { id })) setView(null); }}
      retry={async () => { const r = await act("battleRetry", { id }); if (r) { beep([262, 330, 392, 523]); setAgain((n) => n + 1); } return r; }}
      win={async () => {
        const r = await act<{ gain: number; first: boolean }>("battleWin", { id });
        if (!r) return false;
        const before = new Map(s.kids.map((k) => [k.id, k]));
        setWon({ ...r, stage: b.b, p: b.p, up: b.p.flatMap((f) => { const xp = before.get(f.id)?.xp ?? 0; return level(xp + r.gain) > level(xp) ? [`${f.name} ${level(xp + r.gain)}`] : []; }) });
        beep([523, 659, 784, 1047, 1319, 1568]); setView(null); return true;
      }} />{toast}</div>;
  }
  if (view && view !== "fight") return <div id="app"><Quiz stage={view.stage} kids={view.kids} quiz={s.quiz[s.week]} busy={busy} exit={() => setView(null)}
    start={async (correct) => { if (await act("battleStart", { stage: view.stage, kids: view.kids.map((k) => k.id), correct })) { beep([262, 330, 392, 523]); setView("fight"); } }} />{toast}</div>;
  const p: P = { s, act, busy, tell };
  return (
    <div id="app"><Bar title={s.church.name} role="teacher"><span className="gem">{s.me.name} 선생님</span></Bar>
      <Tabs list={[["boss", "보스전"], ["att", `출석과 승인${s.pending.length ? ` (${s.pending.length})` : ""}`], ["kids", "아이들"], ["word", "말씀"], ["quiz", "퀴즈"], ["more", "설정"]]} now={tab} go={setTab} />
      <main>{tab === "boss" ? <Lobby {...p} resume={() => setView("fight")} quiz={(stage, kids) => setView({ stage, kids })} /> : tab === "att" ? <Attend {...p} /> : tab === "kids" ? <Kids {...p} /> : tab === "word" ? <Word {...p} /> : tab === "quiz" ? <QuizMaker {...p} draft={draft} setDraft={setDraft} /> : <More {...p} />}</main>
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
    <h2 style={{ marginTop: 22 }}>선생님이 확인할 퀘스트</h2><p className="note">부모님이 3일 동안 확인하지 못한 퀘스트가 여기로 와요.</p>
    {s.pending.length ? s.pending.map((q) => <ReviewCard key={q.id} q={q} name={name(q.kidId)} date={md(q.day)} busy={busy} send={async (ok, cheer) => { const r = await act<{ gain: number }>("review", { quest: q.id, ok, cheer }); if (r && ok) { beep([523, 659, 784, 1047]); tell(`${name(q.kidId)}에게 빛의 조각 ${r.gain}개를 전했어요!`); } }} />) : <p style={{ marginTop: 10 }}>넘어온 퀘스트가 없어요.</p>}
  </>;
}

/** 카톡이나 문자에 붙여 보낼 안내문. 아이용과 부모용은 언제나 따로 */
const slip = (s: TeacherState, w: "kid" | "parent", c: Codes, ks: TeacherKid[]) => ks.filter((k) => c[k.id]).map((k) => [
  `[${s.church.name}] ${w === "kid" ? `${k.name}의 모험 코드` : `${k.name} 부모님께`}`, `들어가는 곳: ${location.origin}/c/${s.church.code}`, `교회 코드: ${s.church.code}`, `이름: ${k.name}`, `${w === "kid" ? "아이" : "부모"} 코드: ${c[k.id][w]}`,
  ...(w === "parent" ? ["아이 이름과 이 코드로 들어와 퀘스트를 확인하고 응원해 주세요. 아이에게는 알려 주지 마세요."] : [])].join("\n")).join("\n\n----------\n\n");

function Kids({ s, act, busy, tell }: P) {
  const [find, setFind] = useState(""), [open, setOpen] = useState(""), [all, setAll] = useState<Codes | null>(null);
  const [name, setName] = useState(""), [sib, setSib] = useState("");
  const codes = async () => (await act<{ codes: Codes }>("codes"))?.codes ?? null;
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
    {k && <KidModal key={k.id} s={s} k={k} act={act} busy={busy} tell={tell} codes={codes} close={() => setOpen("")} />}
    {all && <Modal onClose={() => setAll(null)}><h2>전체 코드</h2><p className="note">부모 코드가 보이니 큰 화면에서는 열지 마세요.</p><table className="codes"><thead><tr><th>이름</th><th>아이 코드</th><th>부모 코드</th></tr></thead><tbody>{s.kids.map((x) => <tr key={x.id}><td>{label(s, x)}</td><td>{all[x.id]?.kid}</td><td>{all[x.id]?.parent}</td></tr>)}</tbody></table>
      <p className="note">복사한 안내문에는 모든 아이의 코드가 들어 있어요. 단체방에 그대로 붙이지 말고 한 사람씩 나누어 보내 주세요.</p>
      <div className="row" style={{ marginTop: 10 }}><Copy text={async () => slip(s, "kid", all, s.kids)}>아이용 안내문 복사</Copy><Copy text={async () => slip(s, "parent", all, s.kids)}>부모용 안내문 복사</Copy><button className="go" onClick={() => setAll(null)}>닫기</button></div></Modal>}
  </>;
}

function KidModal({ s, k, act, busy, tell, codes, close }: P & { k: TeacherKid; codes: () => Promise<Codes | null>; close: () => void }) {
  const [c, setC] = useState<Codes | null>(null), [see, setSee] = useState({ kid: false, parent: false }), [name, setName] = useState(k.name), [job, setJob] = useState(false), [sure, setSure] = useState("");
  const show = async (w: "kid" | "parent") => { if (see[w]) return setSee({ ...see, [w]: false }); const v = c ?? (await codes()); if (v) { setC(v); setSee({ ...see, [w]: true }); } };
  const again = async (w: "kid" | "parent") => { if (sure !== w) return setSure(w); setSure(""); if (await act("reissue", { kid: k.id, who: w })) { setC(await codes()); setSee({ ...see, [w]: true }); tell("새 코드를 만들었어요. 이전 코드로는 들어올 수 없어요."); } };
  const text = async (w: "kid" | "parent") => { const v = c ?? (await codes()); return v && slip(s, w, v, [k]); };
  const code = (w: "kid" | "parent", t: string) => <div className="card"><div className="row"><b style={{ minWidth: 84 }}>{t}</b><span className="code">{see[w] && c?.[k.id] ? c[k.id][w] : w === "kid" ? "****" : "******"}</span></div>
    <div className="row" style={{ marginTop: 8 }}><button onClick={() => show(w)}>{see[w] ? "가리기" : "보기"}</button><Copy text={() => text(w)}>안내문 복사</Copy><button disabled={busy} onClick={() => again(w)}>{sure === w ? "정말 바꿀까요?" : "새로 발급"}</button></div>
    {w === "parent" && k.siblings.length > 0 && <p className="note" style={{ marginTop: 6 }}>{k.siblings.map((i) => s.kids.find((x) => x.id === i)?.name).join(", ")}와(과) 함께 써요. 새로 발급하면 모두 바뀌어요.</p>}</div>;
  if (job) return <JobModal k={k} act={act} busy={busy} close={() => setJob(false)} />;
  return <Modal onClose={close}>
    <div className="row"><div style={{ width: 110 }}><Hero e={face(k)} /></div><div><h2>{label(s, k)}</h2><p>{k.job ? `${JOB[k.job].n}, 레벨 ${level(k.xp)}, 기술 ${k.skills[k.job]}단계` : "직업을 아직 안 골랐어요"}</p><p>빛의 조각 {k.gems}개, 함께한 날 {k.days}일</p><Stats k={k} /></div></div>
    {code("kid", "아이 코드")}{code("parent", "부모 코드")}
    <div className="card"><label htmlFor="rn" style={{ marginTop: 0 }}>이름</label><div className="row" style={{ flexWrap: "nowrap" }}><input id="rn" maxLength={12} value={name} onChange={(e) => setName(e.target.value)} /><button style={{ flex: "none" }} disabled={busy || !name.trim() || name.trim() === k.name} onClick={async () => { if (await act("rename", { kid: k.id, name })) tell("이름을 바꿨어요."); }}>바꾸기</button></div>
      <label htmlFor="sl">형제자매</label><select id="sl" value={k.siblings[0] || ""} disabled={busy} onChange={async (e) => { if (await act("sibling", { kid: k.id, sibling: e.target.value || null })) { setC(null); setSee({ kid: false, parent: false }); tell("부모 코드가 바뀌었어요. 다시 확인해 주세요."); } }}><option value="">없음 (부모 코드를 따로 써요)</option>{s.kids.filter((x) => x.id !== k.id).map((x) => <option key={x.id} value={x.id}>{label(s, x)}</option>)}</select>
      <div className="row" style={{ marginTop: 14 }}><button onClick={() => setJob(true)}>직업 바꾸기</button></div></div>
    <div className="row" style={{ marginTop: 14 }}><button className="go" onClick={close}>닫기</button><button disabled={busy} onClick={async () => { if (sure !== "del") return setSure("del"); if (await act("delKid", { kid: k.id })) { tell("지웠어요."); close(); } }}>{sure === "del" ? "정말 지우기 (되돌릴 수 없어요)" : "아이 지우기"}</button></div>
  </Modal>;
}

const short = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
/** 말씀은 저절로 나온다. 선생님은 날짜별로 보기만 한다. */
function Word({ s, act }: P) {
  const [n, setN] = useState(0), [i, setI] = useState(() => { const x = weekdaysOf(s.week).indexOf(s.today); return x < 0 ? 4 : x; }), [seen, setSeen] = useState<Record<string, DayWord>>({});
  const days = weekdaysOf(addDays(s.week, n * 7)), day = days[i], d = seen[day];
  useEffect(() => { if (!d) act<DayWord>("day", { day }).then((r) => setSeen((o) => ({ ...o, [day]: r ?? { qt: "", ask: "", images: [] } }))); }, [act, day, d]);
  return <><h2>날짜별 말씀</h2><p className="note">월요일부터 금요일까지 성서유니온 어린이 매일성경이 저절로 나와요. 아이들도 그날 같은 내용을 봐요.</p>
    <div className="row" style={{ marginTop: 12 }}><button disabled={n <= -4} onClick={() => setN(n - 1)}>이전 주</button><b className="j" style={{ fontSize: 20 }}>{n ? `${short(days[0])} ~ ${short(days[4])}` : "이번 주"}</b><button disabled={n >= 4} onClick={() => setN(n + 1)}>다음 주</button>{n !== 0 && <button onClick={() => setN(0)}>이번 주로</button>}</div>
    <div className="days">{days.map((x, j) => <button key={x} aria-pressed={j === i} onClick={() => setI(j)}>{WEEKDAYS[j]}<small>{x === s.today ? "오늘" : short(x)}</small></button>)}</div>
    {!d ? <p role="status">불러오는 중이에요.</p> : <>
      <div className="card"><h3>QT</h3>{d.qt ? <p className="j" style={{ fontSize: 24 }}>{d.qt}</p> : <p>아직 올라오지 않았거나 성서유니온에 연결하지 못했어요. 잠시 뒤에 다시 봐 주세요.</p>}{d.ask && <p>아이에게 묻는 말: {d.ask}</p>}</div>
      {d.images[1] && <div className="card"><h3>암송</h3><Cut src={d.images[1]} /></div>}
      {d.images.length > 0 && <div className="card"><h3>큐티 책</h3><div className="pages">{d.images.map((u, j) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={u} className="book" src={u} alt={`어린이 매일성경 ${j + 1}쪽`} referrerPolicy="no-referrer" />))}</div><p className="note" style={{ marginTop: 8 }}>저작권: 한국성서유니온선교회</p></div>}
    </>}
  </>;
}

const blank = (): Q => ({ q: "", o: ["", "", "", ""], a: -1 });
function QuizMaker({ s, act, busy, tell, draft, setDraft }: P & { draft: Record<string, Q[]>; setDraft: (d: Record<string, Q[]>) => void }) {
  const next = addDays(s.week, 7), [week, setWeek] = useState(s.week), [err, setErr] = useState("");
  const list = draft[week] ?? s.quiz[week] ?? [], set = (v: Q[]) => { setErr(""); setDraft({ ...draft, [week]: v }); };
  const one = (i: number, x: Partial<Q>) => set(list.map((q, n) => (n === i ? { ...q, ...x } : q)));
  const drop = () => { const d = { ...draft }; delete d[week]; setErr(""); setDraft(d); };
  async function save() {
    let quiz: Q[];
    try { quiz = checkQuiz(list); } catch (e) { return setErr((e as Error).message); }
    if (await act("quiz", { week, quiz })) { drop(); tell("퀴즈를 저장했어요."); }
  }
  return <><h2>보스전 퀴즈</h2><p className="note">문제를 적고 번호마다 보기를 채운 다음, 맞는 번호의 “정답”을 눌러 주세요. 보스전에서는 이 가운데 다섯 문제가 나와요.</p>
    <div className="chips">{[s.week, next].map((w, i) => <button key={w} aria-pressed={week === w} onClick={() => { setWeek(w); setErr(""); }}>{i ? "다음 주" : "이번 주"} ({md(w)} 주일)</button>)}</div>
    <fieldset disabled={busy} className="plain">{list.map((x, i) => <div className="card" key={i}>
      <div className="row" style={{ justifyContent: "space-between" }}><h3>문제 {i + 1}</h3><button style={{ fontSize: 16 }} aria-label={`문제 ${i + 1} 지우기`} onClick={() => set(list.filter((_, n) => n !== i))}>지우기</button></div>
      <input aria-label={`문제 ${i + 1}`} placeholder="문제를 적어 주세요" maxLength={200} value={x.q} onChange={(e) => one(i, { q: e.target.value })} />
      {[0, 1, 2, 3].map((j) => <div className={"opt" + (x.a === j ? " on" : "")} key={j}><b>{j + 1}</b>
        <input aria-label={`문제 ${i + 1}의 ${j + 1}번 보기`} placeholder={`${j + 1}번 보기${j > 1 ? " (비워도 돼요)" : ""}`} maxLength={100} value={x.o[j] ?? ""} onChange={(e) => one(i, { o: [0, 1, 2, 3].map((n) => (n === j ? e.target.value : x.o[n] ?? "")) })} />
        <button aria-label={`문제 ${i + 1}의 정답은 ${j + 1}번`} aria-pressed={x.a === j} onClick={() => one(i, { a: j })}>정답</button></div>)}
    </div>)}
      <div className="row" style={{ marginTop: 14 }}><button disabled={list.length >= QUIZ_MAX} onClick={() => set([...list, blank()])}>문제 추가</button><button onClick={() => set(Array.from({ length: 5 }, blank))}>모두 비우고 새로 만들기</button></div></fieldset>
    <div className="savebar"><p role="status" className={err ? "err" : "note"}>{err || (draft[week] ? "저장하지 않은 내용이 있어요." : "새로 저장하지 않으면 지난주 퀴즈가 그대로 이어져요.")}</p>{draft[week] && <button disabled={busy} onClick={drop}>되돌리기</button>}<button className="go" disabled={busy || !draft[week]} onClick={save}>저장</button></div>
  </>;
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
