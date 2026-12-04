"use client";
import { useFormState, useFormStatus } from "react-dom";
import { saveNotice } from "@/app/actions/content";

function Submit() {
  const { pending } = useFormStatus();
  return <button className="btn sm" disabled={pending}>{pending ? "저장 중…" : "공지 올리기"}</button>;
}

/** 학생 공지: 모든 학생 홈 맨 위에 보여요 · 비우고 저장하면 내려가요 */
export default function NoticeForm({ text }: { text: string | null }) {
  const [state, action] = useFormState(saveNotice, undefined);
  return (
    <form action={action} className="card col">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <b style={{ color: "var(--head)" }}>학생 공지</b>
        <span className="small muted">모든 학생 홈 맨 위에 보여요 · 비우고 저장하면 내려가요</span>
      </div>
      <textarea name="notice" className="textarea" rows={3} defaultValue={text ?? ""} placeholder="예: 이번 주는 금요일 밤 10시까지 ⑤ 숙제를 올려 주세요!" />
      <div className="row" style={{ justifyContent: "flex-end", gap: 10 }}>
        {state?.msg && <span className="small" style={{ color: state.ok ? "var(--olive)" : "var(--red)" }}>{state.msg}</span>}
        <Submit />
      </div>
    </form>
  );
}
