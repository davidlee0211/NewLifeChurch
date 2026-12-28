// 성서유니온 어린이 매일성경 연결. 허락받은 교회만 쓴다 (환경변수 SU_CHURCHES에 교회 코드를 쉼표로, 모두 허용은 *).
// 그림은 저장하지 않고 성서유니온 서버의 주소만 알려준다.
import "server-only";
import { unstable_cache } from "next/cache";
import { Fail } from "./db";
import type { Row } from "./session";

const SITE = "https://sum.su.or.kr:8888", GRADE = { low: "QT4", high: "QT3" } as const;
export type Grade = keyof typeof GRADE;

export function suAllowed(church: Row) {
  const list = (process.env.SU_CHURCHES || "").toLowerCase().split(",").map((x) => x.trim());
  return list.includes("*") || list.includes(church.code);
}
/** "마태복음(Matthew)", "2:13 - 2:23" → "마태복음 2:13-23" */
function toRef(name: unknown, chapter: unknown) {
  const n = String(name || "").replace(/\(.*?\)/g, "").trim(), m = String(chapter || "").match(/^\s*(\d+):(\d+)\s*-\s*(\d+):(\d+)\s*$/);
  if (!n || !m) return "";
  const [, a, b, c, d] = m;
  return `${n} ${a}:${b}` + (a === c ? (b === d ? "" : `-${d}`) : `-${c}:${d}`);
}

let restUntil = 0; // 사이트가 멈췄을 때 요청마다 기다리지 않도록 1분 쉰다
async function load(day: string, grade: Grade): Promise<Row> {
  if (Date.now() < restUntil) throw new Error("쉬는 중");
  try {
    const r = await fetch(SITE + "/Ajax/Bible/BodyMatterDetail", {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(5000),
      headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify({ qt_ty: GRADE[grade], Base_de: day }),
    });
    if (!r.ok) throw new Error("status " + r.status);
    return (await r.json()) || {};
  } catch (e) {
    restUntil = Date.now() + 60e3;
    console.error("[성서유니온]", day, (e as Error).message);
    throw e;
  }
}
class Empty extends Error {} // 아직 올라오지 않은 날. throw하면 캐시에 남지 않아 다음에 다시 찾는다.
const WEEKS2 = { revalidate: 14 * 86400 };
const findRef = unstable_cache(async (day: string) => { const j = await load(day, "low"), ref = toRef(j.Bible_name, j.Bible_chapter); if (!ref) throw new Empty(); return ref; }, ["su-ref"], WEEKS2);
const findImages = unstable_cache(async (day: string, grade: Grade) => {
  const j = await load(day, grade);
  const list = [j.Qt_a1, j.Qt_a2, j.Qt_a3, j.Qt_a4].filter((x) => typeof x === "string" && /^[\w-]+\.(jpe?g|png)$/i.test(x)).map((x) => `${SITE}/Bible_Attach/${GRADE[grade]}/${x}`);
  if (!list.length) throw new Empty();
  return list;
}, ["su-img"], WEEKS2);

/** 그날의 본문 장절. 찾지 못하면 빈 글자 */
export const suRef = (day: string) => findRef(day).catch(() => "");
/** 그날의 교재 그림 주소. 아직 올라오지 않았으면 빈 목록 */
export const suImages = (day: string, grade: Grade) => findImages(day, grade).catch((e) => {
  if (e instanceof Empty) return [] as string[];
  throw new Fail("성서유니온에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요.", 502);
});
