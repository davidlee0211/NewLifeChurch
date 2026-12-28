import "server-only";
import { nameKey } from "@/game/rules";
import { str, type Input } from "./common";
import { db, Fail, isDuplicate, must } from "./db";
import { checkPassword, clearLimit, hashPassword, isSuper, limit, same, signIn, signOut, superSecret, who, type Role, type Row } from "./session";

const churchBy = async (code: string) => {
  const { data, error } = await db().from("lk_churches").select("*").eq("code", code.toLowerCase()).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Fail("그런 교회 코드가 없어요.");
  return data as Row;
};

/** 이름 + 코드. 4자리면 아이, 6자리면 부모 */
export async function login(i: Input, ip: string) {
  const code = str(i.code, 10, 1).replace(/\s/g, ""), name = nameKey(str(i.name, 20, 1));
  await limit("ip:" + ip, 150, 10);
  const church = await churchBy(str(i.church, 20, 1));
  const key = `login:${church.id}:${name}`;
  await limit(key, 5, 10);
  const wrong = new Fail("이름이나 코드가 맞지 않아요.");
  if (/^\d{4}$/.test(code)) {
    const { data: k } = await db().from("lk_kids").select("id, name, code").eq("church_id", church.id).eq("code", code).maybeSingle();
    if (!k || nameKey(k.name) !== name) throw wrong;
    await clearLimit(key);
    signIn("kid", k.id, k.code);
    return { to: "/kid" };
  }
  if (/^\d{6}$/.test(code)) {
    const { data: g } = await db().from("lk_guardians").select("id, code, kids:lk_kids(name)").eq("church_id", church.id).eq("code", code).maybeSingle();
    if (!g || !(g.kids as Row[]).some((k) => nameKey(k.name) === name)) throw wrong;
    await clearLimit(key);
    signIn("parent", g.id, g.code);
    return { to: "/parent" };
  }
  throw wrong;
}

export async function loginTeacher(i: Input, ip: string) {
  const id = str(i.loginId, 20, 1).toLowerCase(), pw = str(i.password, 100, 1);
  await limit("ip:" + ip, 150, 10);
  const church = await churchBy(str(i.church, 20, 1));
  const key = `teacher:${church.id}:${id}`;
  await limit(key, 8, 10);
  const { data: t } = await db().from("lk_teachers").select("id, password_hash").eq("church_id", church.id).eq("login_id", id).maybeSingle();
  if (!(await checkPassword(pw, t?.password_hash)) || !t) throw new Fail("아이디나 비밀번호가 맞지 않아요.");
  await clearLimit(key);
  signIn("teacher", t.id, t.password_hash);
  return { to: "/teacher" };
}

export const teacherFields = (i: Input) => {
  const name = str(i.name, 20, 1), loginId = str(i.loginId, 20).toLowerCase(), password = str(i.password, 100);
  if (!/^[a-z][a-z0-9]{2,19}$/.test(loginId)) throw new Fail("아이디는 영문으로 시작하고 영문과 숫자로 3~20자여야 해요.");
  if (password.length < 8) throw new Fail("비밀번호는 8자 이상이어야 해요.");
  return { name, loginId, password };
};

export async function register(i: Input, ip: string) {
  const name = str(i.churchName, 40, 1), code = str(i.church, 20).toLowerCase(), t = teacherFields(i);
  if (!/^[a-z0-9]{3,20}$/.test(code)) throw new Fail("교회 코드는 영문과 숫자로 3~20자여야 해요.");
  let tz = "Asia/Seoul";
  try { tz = new Intl.DateTimeFormat("en", { timeZone: str(i.tz, 60, 1) }).resolvedOptions().timeZone; } catch {}
  await limit("reg:" + ip, 10, 60);
  let church: Row;
  try { church = await must(db().from("lk_churches").insert({ name, code, tz }).select("*").single()); }
  catch (e) { if (isDuplicate(e)) throw new Fail("이미 쓰고 있는 교회 코드예요."); throw e; }
  try {
    const hash = await hashPassword(t.password);
    const row: Row = await must(db().from("lk_teachers").insert({ church_id: church.id, name: t.name, login_id: t.loginId, password_hash: hash, is_owner: true }).select("id").single());
    signIn("teacher", row.id, hash);
  } catch (e) { await db().from("lk_churches").delete().eq("id", church.id); throw e; }
  return { to: "/teacher" };
}

export async function loginSuper(i: Input, ip: string) {
  await limit("super:" + ip, 5, 10);
  const s = superSecret();
  if (!s || !same(`${str(i.a, 100).toLowerCase()}\n${str(i.b, 100).toLowerCase()}`, s)) throw new Fail("맞지 않아요.");
  signIn("super", "super", s);
  return { to: "/super" };
}

export async function logout(i: Input) {
  if (["kid", "parent", "teacher", "super"].includes(i.role as string)) signOut(i.role as Role);
  return {};
}

/** 첫 화면: 이 기기에 남아 있는 로그인 */
export async function sessions() {
  const [k, p, t] = await Promise.all([who("kid"), who("parent"), who("teacher")]);
  return { kid: k?.me.name as string | undefined, parent: !!p, teacher: t?.me.name as string | undefined, super: isSuper() };
}
