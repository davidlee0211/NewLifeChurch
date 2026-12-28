import Login from "@/components/Login";
export default function Page({ searchParams }: { searchParams: { teacher?: string; made?: string } }) { return <Login asTeacher={!!searchParams.teacher} made={!!searchParams.made} />; }
