// 브라우저의 모든 DB 요청이 거치는 서버 프록시.
// - 세션 쿠키로 사용자/역할을 확인한다 (클라이언트가 보낸 church_id 등은 믿지 않음)
// - 역할별로 허용된 테이블/작업만 실행한다
// - 모든 쿼리에 church_id 조건을 강제로 붙여 다른 교회 데이터에 접근하지 못하게 한다
// - 응답에서 password, (학생에게는) 다른 학생의 login_code를 제거한다
import { NextResponse } from "next/server";
import { getSession, type Session } from "@/lib/server/session";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Step = { m: string; a: unknown[] };
type Op = "select" | "insert" | "update" | "delete";

// church_id 컬럼을 가진 테이블 (churches 자체는 id로 격리)
const CHURCH_TABLES = new Set([
  "teams",
  "students",
  "admins",
  "quest_records",
  "talent_settings",
  "quizzes",
  "game_sessions",
  "qt_topics",
  "weekly_verses",
  "seasons",
  "rps_quizzes",
  "bible_dice_quizzes",
  // 아래 두 개는 현재 DB에 없지만 코드에서 참조함 (없으면 에러만 반환)
  "attendance_records",
  "qt_submissions",
]);

// 역할별 허용 테이블/작업
const STUDENT_READ = new Set([
  "churches",
  "teams",
  "students",
  "quest_records",
  "talent_settings",
  "weekly_verses",
  "seasons",
  "qt_topics",
]);

function allowed(session: Session, table: string, op: Op): boolean {
  if (table !== "churches" && !CHURCH_TABLES.has(table)) return false;
  if (session.role === "super_admin") return true;
  if (session.role === "admin") {
    if (table === "admins") return false; // 교사 계정 정보는 브라우저에서 접근 불가
    if (table === "churches") return op === "select" || op === "update";
    return true;
  }
  // student
  if (op === "select") return STUDENT_READ.has(table);
  if (op === "insert") return table === "quest_records";
  return false;
}

// 기본 작업 이후에 체이닝 가능한 메서드
const FOLLOW_METHODS = new Set([
  "select",
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
  "in",
  "is",
  "not",
  "like",
  "ilike",
  "contains",
  "order",
  "limit",
  "range",
  "single",
  "maybeSingle",
]);

const CHURCH_UPDATABLE = new Set(["name", "logo_url", "primary_color"]);

function deny(message: string, status = 403) {
  return NextResponse.json({ data: null, count: null, error: { message, code: "FORBIDDEN" } }, { status });
}

// 응답에서 민감 컬럼 제거 (중첩된 join 결과까지)
function sanitize(value: unknown, session: Session): unknown {
  if (Array.isArray(value)) return value.map((v) => sanitize(v, session));
  if (value && typeof value === "object") {
    const obj = { ...(value as Record<string, unknown>) };
    delete obj.password;
    if (session.role === "student" && "login_code" in obj && obj.id !== session.id) {
      delete obj.login_code;
    }
    for (const k of Object.keys(obj)) obj[k] = sanitize(obj[k], session);
    return obj;
  }
  return value;
}

function validateStudentInsert(rows: Record<string, unknown>[], session: Session): string | null {
  const base = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/qt-submissions/${session.id}/`;
  for (const row of rows) {
    if (row.type !== "qt") return "학생은 QT 기록만 추가할 수 있습니다.";
    if (row.approved !== false && row.approved !== undefined) return "승인 상태를 지정할 수 없습니다.";
    if (row.talent_earned !== 0 && row.talent_earned !== undefined) return "달란트를 지정할 수 없습니다.";
    if (row.approved_by !== undefined && row.approved_by !== null) return "승인자를 지정할 수 없습니다.";
    if (typeof row.photo_url !== "string" || !row.photo_url.startsWith(base)) return "잘못된 사진 경로입니다.";
  }
  return null;
}

async function handle(request: Request) {
  const session = getSession();
  if (!session) return deny("로그인이 필요합니다.", 401);

  let body: { table?: unknown; steps?: unknown };
  try {
    body = await request.json();
  } catch {
    return deny("잘못된 요청입니다.", 400);
  }

  const table = body.table;
  const steps = body.steps as Step[] | undefined;
  if (typeof table !== "string" || !Array.isArray(steps) || steps.length === 0) {
    return deny("잘못된 요청입니다.", 400);
  }
  for (const s of steps) {
    if (!s || typeof s.m !== "string" || !Array.isArray(s.a)) return deny("잘못된 요청입니다.", 400);
  }

  const [first, ...rest] = steps;
  const op = first.m as Op;
  if (!["select", "insert", "update", "delete"].includes(op)) {
    return deny(`지원하지 않는 작업입니다: ${first.m}`, 400);
  }
  if (!allowed(session, table, op)) return deny("권한이 없습니다.");
  for (const s of rest) {
    if (!FOLLOW_METHODS.has(s.m)) return deny(`지원하지 않는 메서드입니다: ${s.m}`, 400);
  }

  // 민감 컬럼을 조회/필터/정렬에 쓰는 것 자체를 차단 (값 추측 공격 방지)
  const argsText = JSON.stringify(steps.map((s) => [s.m, s.m === "insert" || s.m === "update" ? null : s.a]));
  if (/password/i.test(argsText)) return deny("접근할 수 없는 컬럼입니다.");
  if (session.role === "student") {
    if (/login_code/i.test(argsText)) return deny("접근할 수 없는 컬럼입니다.");
    // 학생은 join(다른 테이블 포함 조회) 불가: student_id 필터를 우회해 남의 기록을 보는 것 방지
    const selects = steps.filter((s) => s.m === "select").map((s) => String(s.a[0] ?? "*"));
    if (selects.some((c) => c.includes("("))) return deny("허용되지 않는 조회입니다.");
  }

  const churchId = session.church_id;
  const scoped = session.role !== "super_admin";

  // 1) 입력 검증/보정을 모두 끝낸 뒤에 2) DB 쿼리를 만든다
  let payload: unknown = null;
  if (op === "insert") {
    const raw = first.a[0];
    const rows = (Array.isArray(raw) ? raw : [raw]) as Record<string, unknown>[];
    if (rows.some((r) => !r || typeof r !== "object")) return deny("잘못된 데이터입니다.", 400);
    const fixed = scoped ? rows.map((r) => ({ ...r, church_id: churchId })) : rows;
    if (session.role === "student") {
      const err = validateStudentInsert(fixed, session);
      if (err) return deny(err);
      fixed.forEach((r) => (r.student_id = session.id));
    }
    payload = Array.isArray(raw) ? fixed : fixed[0];
  } else if (op === "update") {
    const values = { ...((first.a[0] as Record<string, unknown>) || {}) };
    if (scoped) {
      if (table === "churches") {
        for (const k of Object.keys(values)) if (!CHURCH_UPDATABLE.has(k)) delete values[k];
      } else {
        delete values.church_id;
      }
    }
    if (Object.keys(values).length === 0) return deny("변경할 값이 없습니다.", 400);
    payload = values;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q: any = getSupabaseAdmin().from(table);
  if (op === "insert") q = q.insert(payload);
  else if (op === "update") q = q.update(payload);
  else if (op === "delete") q = q.delete();
  else q = q.select(...first.a);


  // 교회 격리 조건 강제
  if (scoped && op !== "insert") {
    q = table === "churches" ? q.eq("id", churchId) : q.eq("church_id", churchId);
    if (session.role === "student" && table === "quest_records") {
      q = q.eq("student_id", session.id);
    }
  }

  for (const s of rest) {
    q = q[s.m](...s.a);
  }

  const { data, error, count, status } = await q;
  return NextResponse.json(
    {
      data: sanitize(data ?? null, session),
      count: count ?? null,
      error: error ? { message: error.message, code: error.code, details: error.details, hint: error.hint } : null,
    },
    { status: error ? status || 400 : 200 }
  );
}

export async function POST(request: Request) {
  try {
    return await handle(request);
  } catch (e) {
    console.error("[api/db]", e);
    return NextResponse.json(
      { data: null, count: null, error: { message: "서버 오류가 발생했습니다.", code: "SERVER_ERROR" } },
      { status: 500 }
    );
  }
}
