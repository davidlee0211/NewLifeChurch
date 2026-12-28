import Login from "@/components/Login";
export default function Page({ searchParams }: { searchParams: { teacher?: string } }) { return <Login asTeacher={!!searchParams.teacher} />; }
