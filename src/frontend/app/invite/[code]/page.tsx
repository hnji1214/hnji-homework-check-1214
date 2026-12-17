import ParentApp from '@/features/parent/ParentApp';

// 보호자 초대 링크: /invite/{code}
export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <div className="mx-auto h-dvh max-w-[480px] overflow-hidden bg-gray-50 lg:border-x lg:border-gray-200">
      <ParentApp inviteCode={code} />
    </div>
  );
}
