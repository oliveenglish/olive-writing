"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveCheck } from "@/app/actions/student";

/** 교재 준비: 워크시트를 인쇄하고 누르는 버튼 */
export default function PrepDone({ unitId, done }: { unitId: string; done: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (done) return <div className="bubble ok">준비 완료 ✓ 이제 ① 앱 단어 학습을 해요</div>;
  return (
    <button type="button" className="btn block" disabled={pending} onClick={() => start(async () => { await saveCheck(unitId, "prep"); router.push("/student"); router.refresh(); })}>
      {pending ? "저장 중…" : "교재 준비 끝났어요"}
    </button>
  );
}
