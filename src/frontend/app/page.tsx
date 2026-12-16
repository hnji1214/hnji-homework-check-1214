import Link from 'next/link';
import { Smartphone, Tablet } from 'lucide-react';
import { Mascot } from '@/features/shared/ui';

export default function EntryPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col items-center justify-center gap-8 px-6">
      <div className="flex flex-col items-center gap-3">
        <Mascot size={72} />
        <h1 className="font-kid text-[28px] font-extrabold">우리집 숙제 체크</h1>
        <p className="t-body text-gray-600">누가 쓰나요?</p>
      </div>
      <div className="flex w-full flex-col gap-4">
        <Link href="/parent" className="shadow-card flex min-h-16 items-center gap-4 rounded-[20px] bg-sky-700 px-6 py-4 text-white">
          <Smartphone size={28} />
          <span className="flex flex-col">
            <span className="t-h2">보호자</span>
            <span className="t-caption opacity-90">숙제 계획, 확인, 보상 관리</span>
          </span>
        </Link>
        <Link href="/kid" className="shadow-card font-kid flex min-h-16 items-center gap-4 rounded-[28px] bg-star-500 px-6 py-4 text-star-ink">
          <Tablet size={30} />
          <span className="flex flex-col">
            <span className="kid-card">아이</span>
            <span className="kid-body">오늘 숙제 체크하러 가기</span>
          </span>
        </Link>
      </div>
      <p className="t-caption text-center text-gray-500">
        시연용 화면입니다. 보호자 로그인은 아무 이메일 + 8자 이상 비밀번호, 아이 PIN은 <b className="tnum text-gray-800">1004</b>입니다. 아직 서버와 연결되지 않아 새로고침하면 데이터가 처음으로 돌아가요.
      </p>
    </main>
  );
}
