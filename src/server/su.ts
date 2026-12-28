// 성서유니온 어린이 매일성경 연결. 허락받은 교회만 쓴다 (환경변수 SU_CHURCHES에 교회 코드를 쉼표로, 모두 허용은 *).
// 그림은 저장하지 않고 성서유니온 서버의 주소만 알려준다.
import "server-only";
import { Fail } from "./db";
import type { Row } from "./session";

const SITE = "https://sum.su.or.kr:8888", GRADE = { low: "QT4", high: "QT3" } as const;
export type Grade = keyof typeof GRADE;
type Page = { ref: string; images: string[] };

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
const memo = new Map<string, Page>();
/** day(YYYY-MM-DD)의 본문과 교재 그림. 아직 올라오지 않은 날은 images가 비어 있다. */
export async function suPage(day: string, grade: Grade): Promise<Page> {
  const type = GRADE[grade], key = type + day, hit = memo.get(key);
  if (hit) return hit;
  let j: Row | null;
  try {
    const r = await fetch(SITE + "/Ajax/Bible/BodyMatterDetail", {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify({ qt_ty: type, Base_de: day }),
    });
    if (!r.ok) throw new Error("status " + r.status);
    j = await r.json();
  } catch (e) {
    console.error("[성서유니온]", day, (e as Error).message);
    throw new Fail("성서유니온에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요.", 502);
  }
  const page = {
    ref: toRef(j?.Bible_name, j?.Bible_chapter),
    images: [j?.Qt_a1, j?.Qt_a2, j?.Qt_a3, j?.Qt_a4].filter((x) => typeof x === "string" && /^[\w-]+\.(jpe?g|png)$/i.test(x)).map((x) => `${SITE}/Bible_Attach/${type}/${x}`),
  };
  if (page.ref && page.images.length) { if (memo.size > 200) memo.clear(); memo.set(key, page); }
  return page;
}
