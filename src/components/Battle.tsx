"use client";
// 보스전: 준비 퀴즈(Quiz)와 전투(Fight). 교실 큰 화면에서 선생님 기기로 진행합니다.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AN, BF, BS, die } from "@/game/art";
import { box, pop, skillFx } from "@/game/fx";
import { basicHit, bossHit, allDown, castSkill, fMax, JOB, nextTurn, type BattleState, type Quiz as Q } from "@/game/rules";
import { beep, emo, hush, plain, say } from "@/game/sound";
import type { TeacherKid } from "@/game/types";
import { Art, Boss, Hz, Scene } from "./art";
import { Modal } from "./ui";

export const shuffle = <T,>(a: T[]) => { const r = [...a]; for (let i = r.length; i > 1;) { const j = Math.floor(Math.random() * i--); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const COLORS = ["#ffd9d2", "#d3eafc", "#fff0b8", "#d5f2d0"];
const Speaker = () => <svg viewBox="0 0 28 24" width="28" height="24" style={{ verticalAlign: -5, marginRight: 6 }} aria-hidden="true"><path d="M2 8h6l8-6v20l-8-6H2z" fill="currentColor" /><path d="M20 7q4 5 0 10M23 3q7 9 0 18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>;

function Party({ kids, a, now = -1, cls = "" }: { kids: TeacherKid[]; a: number; now?: number; cls?: string }) {
  const w = `clamp(70px,${Math.min(15, 64 / Math.min(kids.length, 6))}vw,${kids.length > 8 ? 98 : kids.length > 4 ? 124 : 160}px)`;
  return <div className="party" style={{ "--w": w, maxWidth: "min(100%,calc(var(--w)*6 + 90px))" } as React.CSSProperties}>{kids.map((k, i) => <div key={k.id} className={"m" + (i === now ? " now" : "")}><Hz e={k.e} cls={cls} a={a} crowd={kids.length > 6} /><b>{k.name}</b></div>)}</div>;
}

export function Quiz({ stage, kids: given, quiz, busy, start, exit }: { stage: number; kids: TeacherKid[]; quiz: Q[]; busy: boolean; start: (correct: number) => void; exit: () => void }) {
  // 시작할 때 한 번만 섞는다 (화면 데이터가 새로 와도 문제가 바뀌지 않게)
  const [{ kids, qs }] = useState(() => ({ kids: shuffle(given), qs: shuffle(quiz).slice(0, 5) }));
  const [i, setI] = useState(0), [ok, setOk] = useState(0), [x, setX] = useState<number[]>([]), [done, setDone] = useState(0), [rd, setRd] = useState(-1);
  useEffect(() => hush, []);
  const q = qs[i], l = ok || i || done ? Math.max(1, ok) : 0;
  const bar = (t: string) => <div className="bar"><h1>{t}</h1>{l > 0 && q && <span className="gem">{l}단계 {AN[l - 1]} 오라</span>}<button onClick={exit}>나가기</button></div>;
  if (!q) return <>{bar("준비 완료!")}<section className="quiz"><Scene t={BS[stage][2]} /><div className="qb" style={{ textAlign: "center" }}><h2>{qs.length}문제 중 {ok}개를 맞혔어요!</h2><p className="big" style={{ margin: "4px 0" }}>{l}단계 {AN[l - 1]} 오라</p><p>공격과 회복이 {Math.round(BF[l] * 100)}% 강해져요.</p>
    <button className="go" disabled={busy} style={{ marginTop: 14, fontSize: 26, minHeight: 62, paddingInline: 34 }} onClick={() => start(ok)}>보스전 시작</button></div><Party kids={kids} a={l} cls="joy" /></section></>;
  function answer(n: number) {
    if (n === q.a) { setOk(ok + 1); setDone(1); beep([523, 659, 784, 1047]); }
    else { setX([...x, n]); if (x.length) setDone(-1); beep([220, 175], "sawtooth"); }
  }
  return <>{bar(`준비 퀴즈 ${i + 1} / ${qs.length}`)}<section className="quiz"><Scene t={BS[stage][2]} /><div className="qb">
    <div className="row" style={{ justifyContent: "space-between" }}><span className="pill" style={{ fontSize: 19 }} role="status">{done ? (done > 0 ? "정답이에요!" : "다음엔 할 수 있어요!") : x.length ? "괜찮아요! 한 번 더 상의해요" : `다 같이 상의하고, ${kids[i % kids.length].name} 친구가 눌러요`}</span>
      <button style={{ fontSize: 22 }} onClick={() => say([q.q, ...q.o.map((o, j) => `${"일이삼사"[j]}번. ${o}`)], (n) => setRd(n - 1))}><Speaker />읽어주기</button></div>
    <h2>{q.q}</h2>
    <div className="ops">{q.o.map((o, j) => <button key={o} style={{ "--c": COLORS[j] } as React.CSSProperties} className={`${x.includes(j) ? "x" : ""} ${done && j === q.a ? "yes" : ""} ${rd === j ? "rd" : ""}`} disabled={x.includes(j) || !!done} onClick={() => answer(j)}><i className="no">{j + 1}</i>{emo(o) && <span className="e">{emo(o)}</span>}{plain(o)}</button>)}</div>
    <p className="note" id="vmsg" role="status" />
    {done !== 0 && <div className="row" style={{ marginTop: 12 }}><button className="go" onClick={() => { hush(); setRd(-1); if (i === qs.length - 1) beep([523, 659, 784, 1047, 1319]); setI(i + 1); setX([]); setDone(0); }}>{i < qs.length - 1 ? "다음 문제" : "버프 확인하기"}</button></div>}
  </div><Party kids={kids} a={l} now={done ? -1 : i % kids.length} cls={done > 0 ? "joy" : ""} /></section></>;
}

type Dice = { a: number; b: number; stopA: boolean; stopB: boolean; msg: string; win: boolean };
const d6 = () => 1 + Math.floor(Math.random() * 6);
const $ = (i: string) => document.getElementById(i);
class Left extends Error {} // 전투 화면을 떠나면 진행 중이던 연출을 멈춘다

export function Fight({ initial, save, win, leave, end, retry }: { initial: BattleState; save: (s: BattleState) => Promise<unknown>; win: () => Promise<boolean>; leave: () => void; end: () => void; retry: () => Promise<unknown> }) {
  const [B, setB] = useState(initial), [line, setLine] = useState(""), [busy, setBusy] = useState(false), [ask, setAsk] = useState(false), [paying, setPaying] = useState(false);
  const [pose, setPose] = useState<Record<number, string>>({}), [boss, setBoss] = useState({ m: "", n: 0 }), [dice, setDice] = useState<Dice | null>(null);
  const hist = useRef<BattleState[]>([]), gone = useRef(false), queue = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => { gone.current = false; return () => { gone.current = true; hush(); }; }, []);
  const wait = (ms: number) => new Promise<void>((ok, no) => setTimeout(() => (gone.current ? no(new Left()) : ok()), ms));
  /** 저장은 순서대로 보낸다. 늦게 도착한 옛 상태가 새 상태를 덮지 않게 */
  const store = useCallback((s: BattleState) => { queue.current = queue.current.then(() => save(s)); }, [save]);
  const hitAnim = (m: string) => setBoss((o) => ({ m, n: o.n + 1 }));
  const f = B.p[B.i], k = JOB[f.job], n = B.p.length, per = n < 4 ? n : n === 4 ? 2 : n < 7 ? 3 : n < 13 ? 4 : 5, dark = BS[B.b][2] === 3, lost = !busy && B.hp > 0 && allDown(B);

  async function run(job: () => Promise<void>) {
    if (busy) return;
    hist.current = [...hist.current.slice(-39), B]; setBusy(true);
    try { await job(); } catch (e) { if (!(e instanceof Left)) throw e; }
  }
  const finish = (s: BattleState) => { const t = nextTurn(s); setLine(""); setPose({}); setBoss({ m: "", n: 0 }); setB(t); store(t); setBusy(false); };
  function strike(dmg: number, angry: boolean, text: string) {
    setLine(text + (angry ? " 보스가 화가 나서 더 세졌어요!" : ""));
    if (!dmg) return;
    hitAnim("hit"); const b = box($("bs")!, $("ar")!); pop(b.x, b.y - 30, dmg); beep([196, 130], "sawtooth");
  }
  /** 보스가 쓰러지면 바로 보상을 받는다. 인터넷이 끊겼으면 '보상 받기' 단추로 다시 한다. */
  const claiming = useRef(false);
  const claim = async () => {
    if (claiming.current) return;
    claiming.current = true; setPaying(true);
    await queue.current;
    if (!(await win())) { claiming.current = false; setPaying(false); setBusy(false); }
  };
  const down = async (s: BattleState) => { store(s); await wait(1400); await claim(); };
  // 쓰러뜨린 다음 나갔다가 이어서 들어온 경우
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (initial.hp <= 0) claim(); }, []);

  const roll = () => run(async () => {
    const a = d6(), b = d6(), won = a >= b, me = B.i;
    setLine(`${f.name}, 주사위를 굴렸어요!`); setDice({ a: 1, b: 1, stopA: false, stopB: false, msg: "", win: won });
    const spin = setInterval(() => { setDice((d) => d && { ...d, a: d.stopA ? d.a : d6(), b: d.stopB ? d.b : d6() }); beep([180 + Math.random() * 120], "square"); }, 90);
    try {
      await wait(900); setDice((d) => d && { ...d, a, stopA: true }); beep([392, 523]);
      await wait(850);
    } finally { clearInterval(spin); }
    setDice({ a, b, stopA: true, stopB: true, win: won, msg: a > b ? `${a} 대 ${b}, 이겼어요!` : won ? `${a} 대 ${b}, 비기면 우리 편!` : `${a} 대 ${b}, 아쉬워요!` });
    beep(won ? [523, 659, 784, 1047] : [247, 196, 165], won ? "triangle" : "sawtooth");
    await wait(1000); setDice(null);
    if (!won) { // 졌을 때: 서 있는 모두가 피해
      const h = bossHit(B), fell = h.hits.some(([i]) => h.s.p[i].hp <= 0); setB(h.s); hitAnim("go"); setPose(Object.fromEntries(h.hits.map(([i]) => [i, "hurt"])));
      setLine(`${BS[B.b][0]}의 공격! 모두가 맞았어요.${h.shielded ? " 방패가 막아 줬어요!" : ""}${fell && !h.allDown && h.s.p.some((m) => m.job === "healer" && m.hp > 0) ? " 쓰러진 친구는 치유사가 일으킬 수 있어요!" : ""}`); beep([165, 110], "sawtooth");
      h.hits.forEach(([i, d]) => { const m = box($("m" + i)!, $("ar")!); pop(m.x, m.y - (n > 6 ? 8 : 20), d, n > 6 ? "sm" : ""); });
      await wait(1500);
      if (!h.allDown) return finish(h.s);
      setPose({}); store(h.s); beep([330, 262, 220, 175]); return setBusy(false); // 모두 쓰러지면 아래의 다시 도전 창이 뜬다
    }
    const ult = a === 6 && f.lv > 2; // 이겼을 때: 공격하고 이어서 기술
    setLine(`${f.name}, 공격!`); setPose({ [me]: "atk" }); beep([330, 220], "square"); await wait(380);
    const one = basicHit(B); setB(one.s); strike(one.dmg, one.angry, `${f.name}, 공격!`);
    if (!one.s.hp) return down(one.s);
    await wait(700);
    const name = `${f.name}, ${ult ? "필살기 " : ""}${k.s}!`; setLine(name); setPose({ [me]: f.job === "archer" ? "atk" : "joy" }); beep(ult ? [523, 659, 784, 1047, 1319] : [523, 659, 880]);
    const t = skillFx(f.job, f.sk, ult, $("ar")!, $("m" + me)!, $("party")!, $("bs")!.querySelector("svg")!), two = castSkill(one.s, ult);
    await wait(t * 0.85);
    setB(two.s); strike(two.dmg, two.angry, name); two.heal.forEach(([i, h]) => { const m = box($("m" + i)!, $("ar")!); pop(m.x, m.y - 20, "+" + h, "heal"); });
    if (!two.s.hp) return down(two.s);
    await wait(1100); finish(two.s);
  });
  const undo = () => { const s = hist.current.pop(); if (!s || busy) return; setLine(""); setB(s); store(s); };
  const die6 = useMemo(() => die(6), []);

  return (
    <section className="fight">
      <div className="arena" id="ar"><Scene t={BS[B.b][2]} />
        <div className="bb"><h2 style={dark ? { color: "#fff" } : undefined}>{B.b + 1}단계 {BS[B.b][0]}</h2><div className="hpb" role="img" aria-label={`보스 체력 ${B.hp}`}><i style={{ width: `${(100 * B.hp) / B.max}%` }} /></div><p role="status">{line || "주사위로 보스를 이기면 공격할 수 있어요!"}</p></div>
        <div className="party" id="party" style={{ "--w": `clamp(56px,min(${(49 / per - 1.2).toFixed(1)}vw,${((n > 9 ? 40 : 43) / Math.ceil(n / per)).toFixed(1)}vh),200px)`, maxWidth: `calc(var(--w)*${per} + ${per * 16}px)`, margin: "0 auto" } as React.CSSProperties}>
          {B.p.map((m, i) => <div key={m.id} id={"m" + i} className={`m ${i === B.i ? "now" : ""} ${m.hp <= 0 ? "down" : ""}`}>
            {i === B.i && <svg className="turn" viewBox="0 0 40 34" aria-hidden="true"><path d="M20 31L4 5H36z" fill="#ffc93c" stroke="#4a2f36" strokeWidth="3.7" strokeLinejoin="round" /></svg>}
            <Hz e={m.e} cls={pose[i] || ""} a={m.hp > 0 ? B.l : 0} crowd={n > 6} /><b>{m.name}</b><div className="hpb" role="img" aria-label={`체력 ${m.hp}`}><i style={{ width: `${(100 * m.hp) / fMax(m)}%` }} /></div></div>)}
        </div>
        <div className="bossbox" id="bs"><Boss key={boss.n} i={B.b} m={boss.m} /></div><div id="fx" />
        {dice && <div id="dice"><div className="dbox"><div><div className={`die ${dice.stopA ? (dice.stopB && dice.win ? "top" : "") : "spin"}`}><Art html={die(dice.a)} /></div><b>{f.name}</b></div><strong>대결!</strong>
          <div><div className={`die ${dice.stopB ? (dice.win ? "" : "top") : "spin"}`}><Art html={die(dice.b, true)} /></div><b>{BS[B.b][0]}</b></div><p role="status" className={dice.win ? "w" : "l"}>{dice.msg}</p></div></div>}
      </div>
      <div className="cmd"><div><p>{B.r}라운드, {AN[B.l - 1]} 오라 {B.l}단계{B.sh ? ", 방패 켜짐" : ""}</p><h2>{k.n} {f.name}의 차례</h2><div className="row" style={{ marginTop: 6 }}><button style={{ fontSize: 16 }} disabled={busy || !hist.current.length} onClick={undo}>되돌리기</button><button style={{ fontSize: 16 }} disabled={busy} onClick={() => setAsk(true)}>그만하기</button></div></div>
        <div id="acts">{B.hp <= 0 ? <button className="go roll" disabled={busy || paying} onClick={claim}><span>보상 받기</span></button>
          : <button className="go roll" disabled={busy || lost} onClick={roll}><Art html={die6} /><span>주사위 굴리기<small>이기거나 비기면 공격 + {k.s} {f.sk}단계{f.lv > 2 ? ", 6으로 이기면 필살기!" : ""}</small></span></button>}</div></div>
      {lost && <Modal><h2>아쉬워요! 모두 쓰러졌어요</h2><p className="big">다시 도전해 볼까요?</p><p>보스 체력이 {Math.ceil((100 * B.hp) / B.max)}% 남았어요. 몇 번이든 다시 할 수 있고, 이기면 보상은 똑같아요.</p>
        <div className="row" style={{ marginTop: 14 }}><button className="go" style={{ fontSize: 24 }} disabled={paying} onClick={async () => { setPaying(true); await queue.current; if (!(await retry())) setPaying(false); }}>다시 도전</button><button disabled={paying} onClick={end}>오늘은 그만하기</button></div></Modal>}
      {ask && <Modal onClose={() => setAsk(false)}><h2>보스전을 멈출까요?</h2><p>그냥 나가면 다음에 이 자리부터 이어서 할 수 있어요.</p><div className="row" style={{ marginTop: 14 }}><button className="go" onClick={() => setAsk(false)}>계속하기</button><button onClick={() => { queue.current.then(leave); }}>나갔다가 이어 하기</button><button onClick={end}>끝내고 지우기</button></div></Modal>}
    </section>
  );
}
