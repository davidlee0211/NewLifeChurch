import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error node가 직접 실행할 때는 확장자가 필요하다
import * as R from "./rules.ts";

const e = (o = {}) => ({ skin: 0, hair: 0, hc: 0, eye: 0, hat: 0, body: 0, wep: 0, shd: 0, cape: 0, foot: 0, ...o });
const f = (job: (typeof R.JOBS)[number], o = {}) => ({ id: job, name: job, job, lv: 1, sk: 1, e: e(), ...o });
const team = () => R.newBattle(0, 5, [f("knight"), f("archer"), f("healer")]);

test("레벨은 100마다 오르고 30에서 멈춘다", () => {
  assert.deepEqual([0, 99, 100, 2900, 99999].map(R.level), [1, 1, 2, 30, 30]);
});
test("빛 친구는 7, 21, 50일에 자란다", () => assert.deepEqual([0, 6, 7, 21, 50].map(R.companion), [1, 1, 2, 3, 4]));
test("장비 능력치", () => {
  assert.equal(R.attack("knight", 1, e({ wep: 6 })), 23);
  assert.equal(R.defense(e({ hat: 6, body: 4, shd: 3, cape: 3, foot: 2 })), 22);
});
test("보스 체력과 오라", () => {
  const b = team();
  // 실제 팀(기술 1): 기사 14*1.3 + 궁수 18*3 + 치유사 12 = 84.2, 1단계 기준(기술 2): 18.2 + 18*3.25 + 12 = 88.7 → 평균 86.45
  assert.equal(b.max, Math.round(86.45 * 0.68 * 2.8));
  assert.equal(b.l, 5);
  assert.equal(R.newBattle(0, 0, [f("knight")]).l, 1);
});
test("기사는 방패를 켜고, 방패는 한 번만 막는다", () => {
  const s = R.castSkill(team(), false).s;
  assert.ok(Math.abs(s.sh - 0.4) < 1e-9);
  const plain = R.bossHit(team()), shield = R.bossHit(s);
  assert.ok(shield.hits[0][1] < plain.hits[0][1]);
  assert.equal(shield.s.sh, 0);
});
test("치유사는 쓰러진 친구를 일으키고 최대 체력을 넘지 않는다", () => {
  const b = team(); b.i = 2; b.p[0].hp = 0; b.p[1].hp = 89;
  const r = R.castSkill(b, true).s;
  assert.ok(r.p[0].hp > 0);
  assert.equal(r.p[1].hp, 90);
  assert.equal(b.p[0].hp, 0, "원본 상태는 바뀌지 않아야 되돌리기가 된다");
});
test("쓰러진 아이는 맞지 않고, 모두 쓰러지면 알려준다", () => {
  const b = team(); b.p[0].hp = 0; b.p[1].hp = 1; b.p[2].hp = 1;
  const r = R.bossHit(b);
  assert.equal(r.hits.length, 2);
  assert.equal(r.allDown, true);
});
test("차례는 한 바퀴 돌면 라운드가 오른다", () => {
  let s = team(); for (let i = 0; i < 3; i++) s = R.nextTurn(s);
  assert.deepEqual([s.i, s.r], [0, 2]);
});
test("쓰러진 아이는 건너뛰고, 치유사의 기술로만 일어난다", () => {
  const b = team(); b.p[1].hp = 0; b.i = 0;
  assert.equal(R.nextTurn(b).i, 2);
  b.i = b.p.findIndex((m) => m.job === "healer");
  assert.ok(R.castSkill(b, false).s.p[1].hp > 0);
});
test("보통 팀은 절반쯤 이기고, 레벨을 올리면 더 잘 이긴다", () => {
  const rate = (n: number, stage: number, lv: number, sk: number) => {
    let win = 0, turns = 0; const N = 1500;
    for (let g = 0; g < N; g++) {
      let s = R.newBattle(stage, 3, Array.from({ length: n }, (_, i) => f(i % 5 === 2 ? "healer" : i % 2 ? "knight" : "archer", { id: String(i), lv, sk })));
      while (s.hp > 0 && !R.allDown(s)) {
        const a = 1 + Math.floor(Math.random() * 6), b = 1 + Math.floor(Math.random() * 6);
        if (a >= b) { s = R.basicHit(s).s; if (s.hp > 0) s = R.castSkill(s, a === 6 && lv > 2).s; }
        else s = R.bossHit(s).s;
        turns++;
        if (s.hp > 0 && !R.allDown(s)) s = R.nextTurn(s);
      }
      if (s.hp <= 0) win++;
    }
    assert.ok(turns / N / n < 6, "너무 길다");
    return win / N;
  };
  for (const n of [10, 15, 20]) for (const [stage, lv, sk] of [[0, 1, 2], [4, 7, 4]]) { const w = rate(n, stage, lv, sk); assert.ok(w > 0.38 && w < 0.62, `${n}명 ${stage + 1}단계 승률 ${w}`); }
  assert.ok(rate(10, 4, 15, 5) > rate(10, 4, 3, 2) + 0.1);
});
test("날짜: 주일은 그날, 월요일은 다가오는 주일", () => {
  assert.equal(R.sundayOf("2026-12-27"), "2026-12-27");
  assert.equal(R.sundayOf("2026-12-28"), "2027-01-03");
  assert.equal(R.daysLeft("2026-12-28"), 6);
  // 같은 순간이라도 교회 시간대에 따라 날짜가 다르다
  const t = new Date("2026-12-28T02:00:00Z");
  assert.deepEqual([R.todayIn("Asia/Seoul", t), R.todayIn("America/Toronto", t)], ["2026-12-28", "2026-12-27"]);
});
test("이름은 띄어쓰기와 한글 조합 방식이 달라도 같다", () => assert.equal(R.nameKey(" 김 하늘 ".normalize("NFD")), R.nameKey("김하늘")));
test("퀴즈 검사: 빈 것은 빼고 정답 위치를 맞춘다", () => {
  assert.deepEqual(R.checkQuiz(R.DEFAULT_QUIZ), R.DEFAULT_QUIZ);
  const D = R.DEFAULT_QUIZ, x = (v: Partial<R.Quiz>) => [{ q: "문제", o: ["가", "", "나", ""], a: 2, ...v }, ...D];
  assert.deepEqual(R.checkQuiz([{ q: " ", o: ["", ""], a: -1 }, ...x({})])[0], { q: "문제", o: ["가", "나"], a: 1 });
  assert.throws(() => R.checkQuiz(D.slice(0, 4)), /5문제 이상.*4문제/);
  assert.throws(() => R.checkQuiz(x({ q: "" })), /1번 문제의 질문/);
  assert.throws(() => R.checkQuiz(x({ o: ["가"], a: 0 })), /두 개 이상/);
  assert.throws(() => R.checkQuiz(x({ o: ["가", "가 "], a: 0 })), /같은 보기/);
  assert.throws(() => R.checkQuiz(x({ a: 1 })), /정답/);
  assert.throws(() => R.checkQuiz(x({ a: -1 })), /정답/);
});
test("QT는 월요일부터 금요일까지", () => {
  // 2026-12-28은 월요일
  assert.deepEqual(["2026-12-27", "2026-12-28", "2027-01-01", "2027-01-02"].map(R.isQtDay), [false, true, true, false]);
});
test("자동 암송은 이번 주 월요일부터 오늘까지", () => {
  assert.deepEqual(R.memoryDays("2027-01-03", "2026-12-30"), ["2026-12-28", "2026-12-29", "2026-12-30"]);
  assert.equal(R.memoryDays("2027-01-03", "2027-01-03").length, 5);
});
test("장절을 소리 내어 읽기 좋게 바꾼다", () => {
  assert.equal(R.speakRef("사무엘상 17:45-47"), "사무엘상 17장 45절부터 47절");
  assert.equal(R.speakRef("시편 23:1"), "시편 23장 1절");
  assert.equal(R.speakRef("야고보서 4:13-5:6"), "야고보서 4장 13절부터 5장 6절");
  assert.equal(R.speakRef("창세기38장1~30절"), "창세기38장1절부터 30절");
});
