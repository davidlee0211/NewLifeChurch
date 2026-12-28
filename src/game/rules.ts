// 게임 규칙: 화면과 서버가 함께 쓰는 순수 함수 모음. 숫자는 MVP와 같습니다.
export type Job = "knight" | "archer" | "healer";
export type Slot = "hat" | "body" | "wep" | "shd" | "cape" | "foot";
export type Look = { skin: number; hair: number; hc: number; eye: number };
export type Equip = Look & Record<Slot, number>;
export const JOBS: Job[] = ["knight", "archer", "healer"];
export const SLOTS: Slot[] = ["hat", "body", "wep", "shd", "cape", "foot"];

export const JOB: Record<Job, { n: string; d: string; hp: number; atk: number; wep: number[]; s: string; f: string[]; e: (l: number) => string }> = {
  knight: {
    n: "기사", d: "친구들을 지켜요", hp: 120, atk: 14, wep: [1, 2, 6], s: "믿음의 방패",
    f: ["작은 빛 방패", "테두리가 생긴 큰 방패", "방패 3개", "모두를 감싸는 빛의 벽", "날개 달린 거대한 방패"],
    e: (l) => `보스의 다음 공격을 ${35 + l * 5}% 막기`,
  },
  archer: {
    n: "궁수", d: "가장 강하게 공격해요", hp: 90, atk: 18, wep: [3, 9, 7], s: "빛의 화살",
    f: ["빛나는 화살 1개", "꼬리가 달린 화살", "화살 3개", "별 화살 5개", "쏟아지는 빛의 화살"],
    e: (l) => `${1.75 + l * 0.25}배 강한 공격`,
  },
  healer: {
    n: "치유사", d: "친구들을 회복시켜요", hp: 100, atk: 12, wep: [4, 5, 8], s: "새 힘의 찬양",
    f: ["음표 몇 개", "둥글게 도는 음표", "퍼지는 빛의 고리", "내리는 빛의 비", "하늘에서 내려오는 빛기둥"],
    e: (l) => `모두의 체력을 ${15 + l * 5}% 회복하고 쓰러진 친구 일으키기`,
  },
};

/** 기술을 n단계로 올리는 비용 */
export const COST = [0, 0, 60, 120, 200, 300];
export const GAIN = { qt: 10, verse: 20, attendance: 30 };
export const AURA_BONUS = [0, 0.05, 0.1, 0.15, 0.2, 0.3];

const WA: Record<number, number> = { 0: 0, 1: 1, 2: 4, 3: 1, 4: 1, 5: 4, 6: 9, 7: 9, 8: 9, 9: 4 };
const DF: Record<Exclude<Slot, "wep">, number[]> = { hat: [0, 1, 1, 2, 2, 3, 5], body: [0, 1, 2, 3, 5], shd: [0, 1, 3, 5], cape: [0, 1, 1, 3], foot: [0, 1, 4] };

export const level = (xp: number) => Math.min(30, 1 + Math.floor(xp / 100));
export const companion = (days: number) => (days >= 50 ? 4 : days >= 21 ? 3 : days >= 7 ? 2 : 1);
export const maxHp = (job: Job, lv: number) => JOB[job].hp + (lv - 1) * 6;
export const baseAtk = (job: Job, lv: number) => JOB[job].atk + (lv - 1) * 2;
export const attack = (job: Job, lv: number, e: Equip) => baseAtk(job, lv) + (WA[e.wep] || 0);
export const defense = (e: Equip) => (Object.keys(DF) as (keyof typeof DF)[]).reduce((t, s) => t + (DF[s][e[s]] || 0), 0);
export const itemStat = (s: Slot, i: number) => (s === "wep" ? `공격력 +${WA[i] || 0}` : `방어력 +${DF[s][i] || 0}`);

/* ---------- 보스전 ---------- */
export type Fighter = { id: string; name: string; job: Job; lv: number; sk: number; e: Equip; hp: number };
export type BattleState = { b: number; l: number; hp: number; max: number; p: Fighter[]; i: number; r: number; sh: number };

/** 기술이 보스에게 주는 피해 배율 */
export const skillPart = (f: Pick<Fighter, "job" | "sk">) => (f.job === "archer" ? 1.75 + f.sk * 0.25 : f.job === "knight" ? 0.3 : 0);
export const fMax = (f: Fighter) => maxHp(f.job, f.lv);

export function newBattle(stage: number, correct: number, fighters: Omit<Fighter, "hp">[]): BattleState {
  const hp = Math.round(fighters.reduce((s, f) => s + baseAtk(f.job, f.lv) * (1 + skillPart(f)), 0) * 0.68 * (2.8 + stage * 0.05));
  return { b: stage, l: Math.max(1, Math.min(5, correct)), hp, max: hp, p: fighters.map((f) => ({ ...f, hp: maxHp(f.job, f.lv) })), i: 0, r: 1, sh: 0 };
}
const clone = (s: BattleState): BattleState => ({ ...s, p: s.p.map((f) => ({ ...f })) });
const hitBoss = (s: BattleState, d: number) => {
  const calm = s.hp > s.max / 2;
  s.hp = Math.max(0, s.hp - d);
  return calm && s.hp > 0 && s.hp <= s.max / 2;
};

export function basicHit(prev: BattleState) {
  const s = clone(prev), f = s.p[s.i];
  const dmg = Math.round(attack(f.job, f.lv, f.e) * (1 + AURA_BONUS[s.l]));
  return { s, dmg, angry: hitBoss(s, dmg) };
}

export function castSkill(prev: BattleState, ult: boolean) {
  const s = clone(prev), f = s.p[s.i], up = 1 + AURA_BONUS[s.l], u = ult ? 1.6 : 1;
  const heal: [number, number][] = [];
  if (f.job === "knight") s.sh = Math.min(0.9, (0.35 + f.sk * 0.05) * u);
  if (f.job === "healer") {
    const pc = (0.15 + f.sk * 0.05) * u * up;
    s.p.forEach((m, i) => {
      const h = Math.min(fMax(m) - m.hp, Math.round(fMax(m) * pc));
      if (h > 0) { m.hp += h; heal.push([i, h]); }
    });
  }
  const dmg = Math.round(attack(f.job, f.lv, f.e) * up * skillPart(f) * u);
  return { s, dmg, heal, angry: hitBoss(s, dmg) };
}

/** 보스의 공격: 서 있는 모두가 맞는다. 방어력 1마다 2% 감소. */
export function bossHit(prev: BattleState) {
  const s = clone(prev), n = s.p.length, shield = s.sh;
  const f = Math.min(0.34, 2.2 / n) * (0.85 + s.b * 0.05) * (s.hp <= s.max / 2 ? 1.2 : 1);
  const d0 = (s.p.reduce((t, m) => t + fMax(m), 0) / n) * f * (1 - shield);
  const hits: [number, number][] = [];
  s.p.forEach((m, i) => {
    if (m.hp <= 0) return;
    const h = Math.max(1, Math.round(d0 * (1 - defense(m.e) * 0.02)));
    m.hp = Math.max(0, m.hp - h);
    hits.push([i, h]);
  });
  s.sh = 0;
  return { s, hits, shielded: shield > 0, allDown: s.p.every((m) => m.hp <= 0) };
}
export function reviveAll(prev: BattleState) { const s = clone(prev); s.p.forEach((m) => (m.hp = Math.round(fMax(m) * 0.5))); return s; }
export function rise(prev: BattleState) { const s = clone(prev), m = s.p[s.i]; m.hp = Math.round(fMax(m) * 0.6); return s; }
export function nextTurn(prev: BattleState) { const s = clone(prev); s.i++; if (s.i >= s.p.length) { s.i = 0; s.r++; } return s; }

/* ---------- 말씀 ---------- */
export type Qt = { qt: string; ask: string };
export const WEEKDAYS = ["월", "화", "수", "목", "금"];
export const DEFAULT_ASK = "오늘 말씀에서 마음에 남은 것은 무엇인가요?";
/** 매일성경을 쓸 수 없는 교회에 보여주는 예시. 월요일부터 금요일까지 */
const SAMPLE_QTS: Qt[] = [
  { qt: "사무엘상 16:6-13", ask: "하나님은 사람의 무엇을 보신다고 하셨나요?" },
  { qt: "사무엘상 17:1-11", ask: "골리앗을 본 이스라엘 사람들의 마음은 어땠을까요?" },
  { qt: "사무엘상 17:32-37", ask: "다윗은 왜 골리앗을 무서워하지 않았을까요?" },
  { qt: "사무엘상 17:38-40", ask: "다윗은 갑옷 대신 무엇을 들고 나갔나요?" },
  { qt: "사무엘상 17:45-50", ask: "다윗이 골리앗 앞에서 용기를 낼 수 있었던 까닭은 무엇일까요?" },
];
export const SAMPLE_VERSES: [string, string][] = [
  ["시편 23:1", "여호와는 나의 목자시니 내가 부족함이 없으리로다"],
  ["빌립보서 4:13", "내게 능력 주시는 자 안에서 내가 모든 것을 할 수 있느니라"],
  ["데살로니가전서 5:16", "항상 기뻐하라"],
];
/** 그날의 QT. 주말이면 null. auto면 그 날짜의 매일성경(su)이고 qt는 서버가 채운다. */
export function qtOn(auto: boolean, day: string): (Qt & { su?: string }) | null {
  const x = SAMPLE_QTS[new Date(day + "T00:00:00Z").getUTCDay() - 1];
  return !x ? null : auto ? { qt: "", ask: DEFAULT_ASK, su: day } : x;
}
/** 그 주일 앞의 월요일부터 금요일까지 */
export const weekdaysOf = (week: string) => WEEKDAYS.map((_, i) => addDays(week, i - 6));
/** 이번 주에 외울 수 있는 큐티 날짜들 (월요일부터 오늘까지) */
export const memoryDays = (week: string, today: string) => weekdaysOf(week).filter((d) => d <= today);
export const memoryRef = (day: string) => `${md(day)} 세 번 읽기`;
/** 소리 내어 읽을 때: 사무엘상 17:45-47 → 사무엘상 17장 45절부터 47절 */
export const speakRef = (r: string) => r.replace(/(\d+):(\d+)/g, "$1장 $2절").replace(/절?\s*[-~–]\s*/g, "절부터 ").replace(/(\d)$/, "$1절");

/* ---------- 보스전 퀴즈 ---------- */
/** q 문제, o 보기(2~4개), a 정답 보기의 위치 (0부터, 안 골랐으면 -1) */
export type Quiz = { q: string; o: string[]; a: number };
export const QUIZ_MIN = 5, QUIZ_MAX = 30;
/** 빈 문제와 빈 보기를 뺀 목록. 잘못되면 이유를 담아 throw */
export function checkQuiz(list: Quiz[]): Quiz[] {
  const out = list.flatMap((x, i) => {
    const n = `${i + 1}번 문제`, q = x.q.trim(), all = x.o.map((t) => t.trim()), o = all.filter(Boolean);
    if (!q && !o.length) return [];
    if (!q) throw new Error(`${n}의 질문을 적어 주세요.`);
    if (o.length < 2) throw new Error(`${n}의 보기를 두 개 이상 적어 주세요.`);
    if (new Set(o).size !== o.length) throw new Error(`${n}에 같은 보기가 있어요.`);
    if (!all[x.a]) throw new Error(`${n}의 정답을 골라 주세요.`);
    return [{ q, o, a: o.indexOf(all[x.a]) }];
  });
  if (out.length < QUIZ_MIN) throw new Error(`퀴즈를 ${QUIZ_MIN}문제 이상 만들어 주세요. 지금은 ${out.length}문제예요.`);
  if (out.length > QUIZ_MAX) throw new Error(`퀴즈는 ${QUIZ_MAX}문제까지 만들 수 있어요.`);
  return out;
}
export const DEFAULT_QUIZ: Quiz[] = [
  { q: "다윗이 골리앗을 이길 때 던진 것은?", o: ["🏹 활", "🪨 물맷돌", "🔨 망치", "🪓 도끼"], a: 1 },
  { q: "다윗이 돌보던 동물은?", o: ["🐑 양", "🐷 돼지", "🐔 닭", "🐟 물고기"], a: 0 },
  { q: "다윗이 시냇가에서 고른 돌은 몇 개였나요?", o: ["☝️ 한 개", "✌️ 두 개", "🖐️ 다섯 개", "🙌 열 개"], a: 2 },
  { q: "다윗이 양을 지키려고 물리친 동물은?", o: ["🐘 코끼리", "🐍 뱀", "🦊 여우", "🦁 사자와 곰"], a: 3 },
  { q: "사울 왕이 다윗에게 입혀 주려고 한 것은?", o: ["🧣 목도리", "🛡️ 갑옷", "🧤 장갑", "🎒 가방"], a: 1 },
  { q: "다윗은 누구를 믿고 싸웠나요?", o: ["👑 사울 왕", "💪 자기 힘", "🙏 하나님", "🗡️ 큰 칼"], a: 2 },
];

/* ---------- 날짜 (YYYY-MM-DD) ---------- */
export const todayIn = (tz: string, now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
export const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
/** 주일까지 남은 날 (주일이면 0) */
export const daysLeft = (d: string) => (7 - new Date(d + "T00:00:00Z").getUTCDay()) % 7;
export const sundayOf = (d: string) => addDays(d, daysLeft(d));
export const md = (d: string) => `${+d.slice(5, 7)}월 ${+d.slice(8)}일`;
/** 이름 비교용: 공백 제거 + 한글 자모 조합 통일 */
export const nameKey = (s: string) => s.normalize("NFC").replace(/\s/g, "").toLowerCase();
