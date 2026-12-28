"use client";
import { useEffect, useState } from "react";
import { Boss, Comp, Crop, Hero, Hz, Scene } from "@/components/art";
import { Bar, Cut, JobPick, Loading, Modal, starter, Stats, Tabs, useRole, type Act } from "@/components/ui";
import { EYE, HAIR, HC, I, SKIN } from "@/game/art";
import { skillFx } from "@/game/fx";
import { companion, COST, daysLeft, GAIN, itemStat, JOB, level, lines, speakRef, type Equip, type Job, type Look, type Slot } from "@/game/rules";
import { beep, say } from "@/game/sound";
import type { Kid, KidState, Quest } from "@/game/types";

type P = { s: KidState; k: Kid & { job: Job }; act: Act; busy: boolean; tell: (t: string) => void };

export default function KidPage() {
  const { state: s, act, busy, toast, say: tell } = useRole<KidState>("kid");
  const [tab, setTab] = useState<"room" | "quest" | "shop" | "skill">("room");
  if (!s) return <Loading toast={toast} />;
  if (!s.kid.job) return <Setup s={s} act={act} busy={busy} toast={toast} />;
  const p: P = { s, k: s.kid as P["k"], act, busy, tell };
  return (
    <div id="app">
      <Bar title={s.kid.name} role="kid"><span className="gem">{JOB[p.k.job].n} 레벨 {level(s.kid.xp)}</span><span className="gem">빛의 조각 {s.kid.gems}</span></Bar>
      <Tabs list={[["room", "내 방"], ["quest", "퀘스트"], ["shop", "상점"], ["skill", "기술"]]} now={tab} go={setTab} />
      <main>{tab === "room" ? <Room {...p} /> : tab === "quest" ? <Quests {...p} /> : tab === "shop" ? <Shop {...p} /> : <Skill key={p.k.job} {...p} />}</main>
      {toast}
    </div>
  );
}

function LookPick({ e, set }: { e: Equip; set: (n: keyof Look, i: number) => void }) {
  const sw = (n: keyof Look, list: string[], t: string) => <><h3>{t}</h3><div className="sw">{list.map((c, i) => <button key={c} type="button" style={{ background: c }} aria-pressed={e[n] === i} aria-label={`${t} ${i + 1}`} onClick={() => set(n, i)} />)}</div></>;
  return <>{sw("skin", SKIN, "피부색")}{sw("hc", HC, "머리색")}{sw("eye", EYE, "눈 색")}
    <div className="grid">{HAIR.map((h, i) => <button key={h[0]} type="button" aria-pressed={e.hair === i} onClick={() => set("hair", i)}><Crop e={{ ...e, hair: i, hat: 0, wep: 0, shd: 0, cape: 0 }} v="look" />{h[0]}</button>)}</div></>;
}

/** 첫 로그인: 직업과 모습 고르기 */
function Setup({ s, act, busy, toast }: { s: KidState; act: Act; busy: boolean; toast: React.ReactNode }) {
  const [job, setJob] = useState<Job | null>(null), [look, setLook] = useState<Look>({ skin: 0, hair: 0, hc: 0, eye: 0 }), [step, setStep] = useState(0);
  return (
    <div id="app"><Bar title={`${s.kid.name}, 반가워요!`} role="kid" /><main className="setup">
      {step === 0 || !job ? <><h2>어떤 직업으로 모험할까요?</h2><JobPick now={job} pick={setJob} />
        <p className="note" style={{ margin: "12px 0" }}>직업은 나중에 언제든 바꿀 수 있어요. 기술 단계는 직업마다 따로 쌓여요.</p>
        <button className="go" disabled={!job} onClick={() => setStep(1)}>다음</button></>
        : <><h2>내 모습을 꾸며 볼까요?</h2><div className="shop"><div className="scene"><Scene /><Hero e={{ ...starter(job), ...look }} /></div>
          <div><LookPick e={{ ...starter(job), ...look }} set={(n, i) => setLook({ ...look, [n]: i })} />
            <div className="row" style={{ marginTop: 16 }}><button onClick={() => setStep(0)}>뒤로</button><button className="go" disabled={busy} onClick={async () => { if (await act("setup", { job, look })) beep([523, 659, 784]); }}>모험 시작</button></div></div></div></>}
    </main>{toast}</div>
  );
}

function Room({ s, k, act, busy, tell }: P) {
  const [joy, setJoy] = useState(false), [pick, setPick] = useState<Job | null>(null);
  useEffect(() => { if (!joy) return; const t = setTimeout(() => setJoy(false), 1600); return () => clearTimeout(t); }, [joy]);
  const cheer = s.quests.find((q) => q.cheer)?.cheer, n = daysLeft(s.today), c = companion(k.days), x = k.xp % 100, lv = level(k.xp);
  return <>
    <div className="scene room"><Scene /><div className="bub">{cheer || "오늘도 같이 말씀을 읽어 보자!"}</div>
      <div className="shade"><Boss i={Math.min(s.stage, 9)} />{n ? `보스전까지 ${n}일` : "오늘은 보스전!"}</div>
      <button className="me" aria-label="캐릭터 인사하기" onClick={() => { setJoy(true); beep([523, 784]); }}><Hz e={k.e} cls={joy ? "joy" : ""} /></button>
      <div className="co"><Comp l={c} /></div></div>
    <div className="card"><div className="row" style={{ justifyContent: "space-between" }}><b className="j" style={{ fontSize: 24 }}>{JOB[k.job].n} 레벨 {lv}</b><span>{lv < 30 ? `다음 레벨까지 ${100 - x}` : "가장 높은 레벨이에요!"}</span></div>
      <div className="xp"><i style={{ width: `${lv < 30 ? x : 100}%` }} /></div><Stats k={k} />
      <p style={{ margin: "10px 0" }}>{JOB[k.job].d}. 기술은 <b>{JOB[k.job].s} {k.skills[k.job]}단계</b>예요.</p>
      <button onClick={() => setPick(k.job)}>직업 바꾸기</button>
      <p className="note" style={{ marginTop: 10 }}>빛 친구와 함께한 날 {k.days}일. {c < 4 ? `${[0, 7, 21, 50][c]}일이 되면 빛 친구가 자라요.` : "빛 친구가 다 자랐어요!"}</p></div>
    {pick && <Modal onClose={() => setPick(null)}><h2>직업 바꾸기</h2><p style={{ margin: "6px 0 12px" }}>레벨과 옷은 그대로예요. 기술과 무기는 직업마다 따로 간직해요.</p>
      <JobPick now={pick} pick={setPick} skills={k.skills} />
      <div className="row" style={{ marginTop: 14 }}><button className="go" disabled={busy || pick === k.job} onClick={async () => { if (await act("job", { job: pick })) { tell(`이제 ${JOB[pick].n}예요!`); setPick(null); setJoy(true); beep([523, 659, 784]); } }}>바꾸기</button><button onClick={() => setPick(null)}>닫기</button></div></Modal>}
  </>;
}

const Mark = ({ q }: { q: Quest }) => q.status === "wait" ? <span className="pill">빛 친구가 보고 있어요</span> : q.status === "ok" ? <span className="pill ok">승인받았어요</span> : <span className="pill again">같이 다시 해보자</span>;
/** 성서유니온 어린이 매일성경 (저학년) */
function Book({ day, act, close }: { day: string; act: Act; close: () => void }) {
  const [img, setImg] = useState<string[] | null>(null);
  useEffect(() => { let on = true; act<{ images?: string[] }>("su", { day }).then((r) => { if (on) setImg(r?.images ?? []); }); return () => { on = false; }; }, [act, day]);
  return <Modal onClose={close}><div className="row" style={{ justifyContent: "space-between" }}><h2>어린이 매일성경</h2><button onClick={close}>닫기</button></div>
    {!img ? <p role="status">불러오는 중이에요.</p> : !img.length ? <p>아직 큐티가 올라오지 않았어요. 성경책으로 읽어 볼까요?</p>
      // eslint-disable-next-line @next/next/no-img-element
      : img.map((u, i) => <img key={u} className="book" src={u} alt={`어린이 매일성경 ${i + 1}쪽`} referrerPolicy="no-referrer" />)}
    <p className="note" style={{ marginTop: 8 }}>저작권: 한국성서유니온선교회</p></Modal>;
}
function Quests({ s, act, busy }: P) {
  const q = s.quests.find((x) => x.kind === "qt" && x.day === s.today), w = s.quests.filter((x) => x.kind === "verse" && x.week === s.week), full = w.filter((x) => x.status !== "again").length >= 3;
  const [text, setText] = useState(q?.status === "again" ? q.body : ""), [voice, setVoice] = useState(false), [book, setBook] = useState("");
  const send = async (a: string, i: object) => { if (await act(a, i)) beep([659, 880]); };
  const read = (p: string[]) => { setVoice(true); setTimeout(() => say(p), 0); };
  return <>
    {book && <Book day={book} act={act} close={() => setBook("")} />}
    <h2>오늘의 퀘스트</h2>
    <div className="card"><h3>QT, 빛의 조각 {GAIN.qt}개</h3>{s.qt ? <><p><b>{s.qt.qt}</b> 말씀을 읽고 생각해 보세요.</p><p>{s.qt.ask}</p>{s.qt.su && <button style={{ marginTop: 10 }} onClick={() => setBook(s.qt!.su!)}>어린이 매일성경 펴기</button>}</> : !q && <p>오늘은 QT를 쉬는 날이에요. 암송에 도전해 볼까요?</p>}
      {q && q.status !== "again" ? <><p style={{ margin: "10px 0", overflowWrap: "anywhere" }}>“{q.body}”</p><Mark q={q} /></> : s.qt && <>
        {q && <p style={{ marginTop: 8 }}><Mark q={q} /> {q.cheer}</p>}
        <label htmlFor="qt">한 줄로 적기</label><textarea id="qt" rows={3} maxLength={300} placeholder="어린 동생은 말한 것을 부모님이 적어 주세요" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="row" style={{ marginTop: 10 }}><button className="go" disabled={busy || !text.trim()} onClick={() => send("qt", { text })}>빛 친구에게 보내기</button>
          <button onClick={() => read([speakRef(s.qt!.qt), s.qt!.ask])}>읽어주기</button></div></>}
    </div>
    <h2 style={{ marginTop: 24 }}>이번 주 암송</h2><p className="note">한 절에 빛의 조각 {GAIN.verse}개, 일주일에 세 절까지 보낼 수 있어요.</p>
    {s.memory.map((m) => { const d = w.find((x) => x.ref === m.ref); return (
      <div className="card" key={m.day}><h3>{m.day === s.today ? "오늘의 암송" : m.ref}</h3>{m.passage && <p>{m.passage}</p>}
        {m.image ? <Cut src={m.image} /> : <p>큐티의 “세 번 읽기” 문장을 외워 보세요.</p>}
        <div className="row" style={{ marginTop: 10 }}><button onClick={() => setBook(m.day)}>큐티에서 빈칸 찾기</button>{d && <Mark q={d} />}
          {(!d || d.status === "again") && <button className="go" disabled={busy || full} onClick={() => send("verse", { ref: m.ref })}>외웠어요, 보내기</button>}</div></div>); }).reverse()}
    {lines(s.verses, 2).map(([ref, body]) => { const d = w.find((x) => x.ref === ref); return (
      <div className="card" key={ref}><h3>{ref}</h3><p className="j" style={{ fontSize: 22 }}>{body}</p>
        <div className="row" style={{ marginTop: 10 }}><button onClick={() => read([body])}>들어 보기</button>{d && <Mark q={d} />}
          {(!d || d.status === "again") && <button className="go" disabled={busy || full} onClick={() => send("verse", { ref })}>외웠어요, 보내기</button>}</div></div>); })}
    {voice && <p className="note" id="vmsg" role="status" style={{ marginTop: 10 }} />}
  </>;
}

const SLOT: ["look" | Slot, string][] = [["look", "얼굴"], ["hat", "투구"], ["body", "옷"], ["wep", "무기"], ["shd", "방패"], ["cape", "망토"], ["foot", "신발"]];
function Shop({ k, act, busy, tell }: P) {
  const [slot, setSlot] = useState<"look" | Slot>("hat"), [joy, setJoy] = useState(false);
  useEffect(() => { if (!joy) return; const t = setTimeout(() => setJoy(false), 1900); return () => clearTimeout(t); }, [joy]);
  async function item(i: number) {
    if (slot === "look") return;
    const own = k.own[slot].includes(i), price = I[slot][i][1];
    if (!own && k.gems < price) return tell(`빛의 조각이 ${price - k.gems}개 모자라요. QT와 암송으로 모아 보세요!`);
    const r = await act<{ bought?: boolean }>("item", { slot, item: i });
    if (r?.bought) { beep([659, 880, 1047]); setJoy(true); tell(`${I[slot][i][0]}, 새로 샀어요!`); }
  }
  const look = ({ skin, hair, hc, eye }: Look) => ({ skin, hair, hc, eye });
  return (
    <div className="shop"><div className="scene"><Scene /><Hero e={k.e} cls={joy ? "joy" : ""} /></div><div>
      <Stats k={k} style={{ marginTop: 0, marginBottom: 12 }} />
      <div className="tabs">{SLOT.map(([a, n]) => <button key={a} aria-pressed={a === slot} onClick={() => setSlot(a)}>{n}</button>)}</div>
      {slot === "look" ? <LookPick e={k.e} set={(n, i) => act("look", { look: { ...look(k.e), [n]: i } })} /> : (
        <div className="grid">{(slot === "wep" ? JOB[k.job].wep : I[slot].map((_, i) => i)).map((i) => {
          const on = k.e[slot] === i, own = k.own[slot].includes(i), bare = slot === "body" || slot === "wep" || slot === "shd";
          const e = { ...k.e, ...(bare ? { cape: 0 } : {}), ...(slot === "body" ? { shd: 0, wep: 0 } : {}), ...(slot === "hat" ? { wep: 0 } : {}), [slot]: i };
          return <button key={i} aria-pressed={on} disabled={busy} onClick={() => item(i)}><Crop e={e} v={slot} />{I[slot][i][0]}<small style={{ color: "#24773a" }}>{itemStat(slot, i)}</small><small>{on ? "입는 중" : own ? "입기" : `${I[slot][i][1]}개로 사기`}</small></button>;
        })}</div>)}
      <p className="note" style={{ marginTop: 12 }}>무기는 공격력을, 나머지 장비는 방어력을 올려요. 방어력 1마다 받는 피해가 2%씩 줄어요.</p>
    </div></div>
  );
}

function Skill({ k, act, busy }: P) {
  const J = JOB[k.job], sk = k.skills[k.job], n = sk + 1, [v, setV] = useState(sk), [pose, setPose] = useState(""), [hit, setHit] = useState("");
  function play(level: number, ult: boolean) {
    const $ = (i: string) => document.getElementById(i)!, me = $("me");
    $("fx").innerHTML = ""; setPose(k.job === "archer" ? "atk" : "joy"); beep([523, 659, 880]);
    const t = skillFx(k.job, level, ult, $("ar"), me, me, $("bs").querySelector("svg")!);
    if (k.job === "archer") setTimeout(() => setHit("hit"), t * 0.55);
    setTimeout(() => { setPose(""); setHit(""); }, t + 500);
  }
  return <>
    <h2>{J.s} {sk}단계</h2>
    <div className="scene arena demo" id="ar"><Scene /><Hz id="me" e={k.e} cls={pose} /><div className="bossbox" id="bs"><Boss i={0} m={hit} /></div><div id="fx" /></div>
    <div className="chips">{[1, 2, 3, 4, 5].map((i) => <button key={i} aria-pressed={v === i} onClick={() => { setV(i); play(i, false); }}>{i}단계 보기</button>)}<button onClick={() => play(v, true)}>필살기 보기</button></div>
    <div className="card"><h3>{v}단계: {J.f[v - 1]}</h3><p>{J.e(v)}</p></div>
    <div className="row" style={{ marginTop: 14 }}>{n < 6 ? <>
      <button className="go" style={{ fontSize: 23 }} disabled={busy || k.gems < COST[n]} onClick={async () => { if (await act("skill", { to: n })) { setV(n); play(n, false); } }}>{n}단계로 올리기, {COST[n]}개</button>
      {k.gems < COST[n] && <span>빛의 조각이 {COST[n] - k.gems}개 더 필요해요.</span>}</> : <b className="j" style={{ fontSize: 23 }}>가장 높은 단계예요!</b>}</div>
    <p className="note" style={{ marginTop: 10 }}>기술 단계는 직업마다 따로 쌓여요. 레벨 3부터는 보스전에서 주사위 6이 나오면 필살기가 나가요. 같은 단계의 기술보다 1.6배 강해요.</p>
  </>;
}
