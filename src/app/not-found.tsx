import Link from "next/link";
export default function NotFound() {
  return <main><h2>길을 잃었어요</h2><p>없는 주소예요. <Link href="/">첫 화면으로 돌아가기</Link></p></main>;
}
