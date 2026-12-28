// 서버 전용 Supabase 클라이언트 (secret 키, RLS 우회)
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;
export function db(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_SERVICE_ROLE_KEY 환경변수가 없습니다.");
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) }, // Next의 fetch 캐시 방지
  });
  return client;
}

/** 화면에 그대로 보여줄 수 있는 오류 */
export class Fail extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
/** Supabase 결과에서 데이터만 꺼낸다. 오류면 throw. */
export async function must<T>(q: PromiseLike<{ data: T; error: { message: string; code?: string } | null }>): Promise<NonNullable<T>> {
  const { data, error } = await q;
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data as NonNullable<T>;
}
export const isDuplicate = (e: unknown) => (e as { code?: string })?.code === "23505";
