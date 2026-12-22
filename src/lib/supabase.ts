// 브라우저용 "supabase" 객체.
// 기존 supabase-js와 같은 체이닝 문법(.from().select().eq()...)을 그대로 쓰지만,
// 실제로는 DB에 직접 붙지 않고 서버의 /api/db 로 요청을 보낸다.
// (서버가 세션 쿠키로 권한을 확인하고 service_role 키로 실행)
//
// 스토리지는 /api/storage 에서 서명된 업로드 URL을 받아 업로드한다.
// anon 키는 공개 이미지 URL 생성/서명 URL 업로드에만 쓰이며, RLS가 켜진 뒤에는 테이블에 접근할 수 없다.
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";

type TypedClient = ReturnType<typeof createBrowserClient<Database>>;

type Step = { m: string; a: unknown[] };
type Result = { data: unknown; error: { message: string; code?: string } | null; count: number | null; status: number };

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

let storageClient: ReturnType<typeof createSupabaseClient> | null = null;
function getStorageClient() {
  if (!storageClient) {
    storageClient = createSupabaseClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return storageClient;
}

function handleUnauthorized() {
  // 세션 쿠키가 없거나 만료 → 다시 로그인
  if (typeof window === "undefined") return;
  localStorage.removeItem("user");
  if (window.location.pathname !== "/login") window.location.href = "/login";
}

const METHODS = [
  "select",
  "insert",
  "update",
  "upsert",
  "delete",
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
] as const;

class QueryBuilder implements PromiseLike<Result> {
  private steps: Step[] = [];
  constructor(private table: string) {
    for (const m of METHODS) {
      (this as unknown as Record<string, unknown>)[m] = (...a: unknown[]) => {
        // 뒤쪽 undefined 인자는 제거 (JSON에서 null로 바뀌면 기본값이 적용되지 않음)
        while (a.length > 0 && a[a.length - 1] === undefined) a.pop();
        this.steps.push({ m, a });
        return this;
      };
    }
  }

  private async execute(): Promise<Result> {
    try {
      const res = await fetch("/api/db", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ table: this.table, steps: this.steps }),
      });
      if (res.status === 401) handleUnauthorized();
      const json = await res.json();
      return { data: json.data ?? null, error: json.error ?? null, count: json.count ?? null, status: res.status };
    } catch (e) {
      return { data: null, error: { message: e instanceof Error ? e.message : "네트워크 오류" }, count: null, status: 0 };
    }
  }

  then<T1 = Result, T2 = never>(
    onfulfilled?: ((value: Result) => T1 | PromiseLike<T1>) | null,
    onrejected?: ((reason: unknown) => T2 | PromiseLike<T2>) | null
  ): PromiseLike<T1 | T2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

function storageBucket(bucket: string) {
  const real = getStorageClient().storage.from(bucket);
  return {
    async upload(path: string, file: Blob | File | ArrayBuffer, options?: { contentType?: string; upsert?: boolean }) {
      const res = await fetch("/api/storage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ bucket, path }),
      });
      if (res.status === 401) handleUnauthorized();
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.token) {
        return { data: null, error: { message: json.error?.message || "업로드 권한이 없습니다." } };
      }
      return real.uploadToSignedUrl(json.path, json.token, file, options);
    },
    getPublicUrl(path: string) {
      return real.getPublicUrl(path);
    },
  };
}

const client = {
  from: (table: string) => new QueryBuilder(table),
  storage: { from: storageBucket },
};

// 기존 코드의 타입 추론을 그대로 유지하기 위해 supabase-js 클라이언트 타입으로 노출
export const supabase = client as unknown as TypedClient;
export const createClient = () => supabase;
