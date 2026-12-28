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
  // 기사 14*1.3 + 궁수 18*3 + 치유사 12 = 84.2 → *0.68*2.8
  assert.equal(b.max, Math.round(84.2 * 0.68 * 2.8));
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
  assert.ok(R.reviveAll(r.s).p.every((m: { hp: number }) => m.hp > 0));
});
test("차례는 한 바퀴 돌면 라운드가 오른다", () => {
  let s = team(); for (let i = 0; i < 3; i++) s = R.nextTurn(s);
  assert.deepEqual([s.i, s.r], [0, 2]);
});
test("모든 단계와 인원에서 전투가 적당한 길이로 끝난다", () => {
  for (const n of [1, 3, 8, 15]) for (const stage of [0, 9]) {
    let rounds = 0; const N = 200;
    for (let g = 0; g < N; g++) {
      let s = R.newBattle(stage, 3, Array.from({ length: n }, (_, i) => f(R.JOBS[i % 3], { id: String(i) })));
      for (let t = 0; t < 5000 && s.hp > 0; t++) {
        if (s.p[s.i].hp <= 0) s = R.rise(s);
        const a = 1 + Math.floor(Math.random() * 6), b = 1 + Math.floor(Math.random() * 6);
        if (a >= b) { s = R.basicHit(s).s; if (s.hp > 0) s = R.castSkill(s, a === 6).s; }
        else { const h = R.bossHit(s); s = h.allDown ? R.reviveAll(h.s) : h.s; }
        if (s.hp > 0) s = R.nextTurn(s);
      }
      assert.equal(s.hp, 0); rounds += s.r;
    }
    assert.ok(rounds / N > 1 && rounds / N < 9, `${n}명 ${stage}단계 평균 ${rounds / N}라운드`);
  }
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
test("말씀과 문제 검사", () => {
  R.checkWeekly(R.DEFAULT_WEEKLY);
  assert.throws(() => R.checkWeekly({ ...R.DEFAULT_WEEKLY, quiz: "문제 | 답 | 오답" }), /5문제/);
  assert.throws(() => R.checkWeekly({ ...R.DEFAULT_WEEKLY, verses: "시편 1:1" }), /1번째 줄/);
});
test("QT는 월요일부터 금요일까지, 요일마다 다르다", () => {
  const w = { ...R.DEFAULT_WEEKLY, qts: ["가", "나", "", "라", "마"].map((qt) => ({ qt, ask: "" })) };
  // 2026-12-28은 월요일
  assert.deepEqual(["28", "29", "30", "31"].map((d) => R.qtOn(w, "2026-12-" + d)?.qt), ["가", "나", undefined, "라"]);
  assert.deepEqual(["01", "02", "03", "04"].map((d) => R.qtOn(w, "2027-01-" + d)?.qt), ["마", undefined, undefined, "가"]);
  assert.equal(R.qtOn(w, "2026-12-28")?.ask, R.DEFAULT_ASK);
  R.checkWeekly(w);
  assert.throws(() => R.checkWeekly({ ...w, qts: w.qts.map(() => ({ qt: "", ask: "" })) }), /하루 이상/);
  assert.throws(() => R.checkWeekly({ ...w, qts: w.qts.map((x) => ({ ...x, ask: "질문" })) }), /수요일/);
});
test("매일성경 자동: 빈 요일은 그날의 매일성경, 적은 요일은 적은 본문", () => {
  const w = { ...R.DEFAULT_WEEKLY, auto: true, qts: ["", "나", "", "", ""].map((qt, i) => ({ qt, ask: i ? "" : "질문" })) };
  R.checkWeekly(w);
  assert.deepEqual(R.qtOn(w, "2026-12-28"), { qt: "", ask: "질문", su: "2026-12-28" });
  assert.deepEqual(R.qtOn(w, "2026-12-29"), { qt: "나", ask: R.DEFAULT_ASK });
  assert.equal(R.qtOn(w, "2027-01-02"), null);
});
test("자동 암송은 이번 주 월요일부터 오늘까지", () => {
  const w = { ...R.DEFAULT_WEEKLY, auto: true, verses: "", qts: ["", "나", "", "", ""].map((qt) => ({ qt, ask: "" })) };
  R.checkWeekly(w);
  assert.deepEqual(R.memoryDays(w, "2027-01-03", "2026-12-30"), ["2026-12-28", "2026-12-30"]);
  assert.equal(R.memoryDays(w, "2027-01-03", "2027-01-03").length, 4);
  assert.deepEqual(R.memoryDays({ ...w, auto: false }, "2027-01-03", "2027-01-03"), []);
});
test("장절을 소리 내어 읽기 좋게 바꾼다", () => {
  assert.equal(R.speakRef("사무엘상 17:45-47"), "사무엘상 17장 45절부터 47절");
  assert.equal(R.speakRef("시편 23:1"), "시편 23장 1절");
  assert.equal(R.speakRef("야고보서 4:13-5:6"), "야고보서 4장 13절부터 5장 6절");
  assert.equal(R.speakRef("창세기38장1~30절"), "창세기38장1절부터 30절");
});
