import Login from "@/components/Login";
/** 교회 전용 주소: 교회 코드가 미리 채워진 로그인 */
export default function Page({ params, searchParams }: { params: { code: string }; searchParams: { teacher?: string } }) { return <Login asTeacher={!!searchParams.teacher} code={params.code.replace(/[^a-zA-Z0-9]/g, "").slice(0, 20).toLowerCase()} />; }
