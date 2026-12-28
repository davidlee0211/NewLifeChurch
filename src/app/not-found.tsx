import Link from "next/link";
export default function NotFound() {
  return <main><h2>길을 잃었어요</h2><p style={{ marginBottom: 14 }}>없는 주소예요.</p><Link className="btn" href="/">첫 화면으로 돌아가기</Link></main>;
}
