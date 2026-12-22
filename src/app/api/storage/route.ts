// 스토리지 업로드용 서명 URL 발급.
// 브라우저는 이 URL로만 업로드할 수 있고, 경로는 역할별로 제한된다.
//   - 학생: qt-submissions/{본인 id}/...
//   - 교사: qt-topics/qt-topics/{본인 교회 id}/...
import { NextResponse } from "next/server";
import { getSession } from "@/lib/server/session";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SAFE_PATH = /^[A-Za-z0-9_\-./]+$/;

export async function POST(request: Request) {
  const session = getSession();
  if (!session) {
    return NextResponse.json({ error: { message: "로그인이 필요합니다." } }, { status: 401 });
  }

  const { bucket, path } = (await request.json().catch(() => ({}))) as { bucket?: string; path?: string };
  if (typeof bucket !== "string" || typeof path !== "string" || !SAFE_PATH.test(path) || path.includes("..")) {
    return NextResponse.json({ error: { message: "잘못된 요청입니다." } }, { status: 400 });
  }

  let ok = false;
  if (bucket === "qt-submissions" && session.role === "student") {
    ok = path.startsWith(`${session.id}/`);
  } else if (bucket === "qt-topics" && session.role === "admin") {
    ok = path.startsWith(`qt-topics/${session.church_id}/`);
  }
  if (!ok) {
    return NextResponse.json({ error: { message: "권한이 없습니다." } }, { status: 403 });
  }

  const { data, error } = await getSupabaseAdmin().storage.from(bucket).createSignedUploadUrl(path);
  if (error || !data) {
    return NextResponse.json({ error: { message: error?.message || "업로드 URL 발급 실패" } }, { status: 500 });
  }
  return NextResponse.json({ path: data.path, token: data.token, error: null });
}
