"use client";
import { useEffect, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { saveNotice } from "@/app/actions/content";

function Submit({ empty }: { empty: boolean }) {
  const { pending } = useFormStatus();
  return <button className="btn sm" disabled={pending}>{pending ? "저장 중…" : empty ? "공지 내리기" : "공지 올리기"}</button>;
}

/** 학생 공지: 모든 학생 또는 한 학생에게 · 학생 홈 맨 위에 보여요 · 비우고 저장하면 내려가요 */
export default function NoticeForm({ students, texts }: { students: { id: string; name: string }[]; texts: Record<string, string> }) {
  const [state, action] = useFormState(saveNotice, undefined);
  const [to, setTo] = useState("all");
  const [text, setText] = useState(texts.all ?? "");
  useEffect(() => setText(texts[to] ?? ""), [to, texts]);
  const posted = Object.entries(texts).filter(([, t]) => t);
  const nameOf = (k: string) => (k === "all" ? "모든 학생" : students.find((s) => s.id === k)?.name ?? "?");
  return (
    <form action={action} className="card col">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <b style={{ color: "var(--head)" }}>학생 공지</b>
        <span className="small muted">학생 홈 맨 위에 보여요 · 비우고 저장하면 내려가요</span>
      </div>
      <label className="field"><span>받는 학생</span>
        <select name="to" className="select" value={to} onChange={(e) => setTo(e.target.value)} style={{ fontSize: 15 }}>
          <option value="all">모든 학생</option>
          {students.map((s) => <option key={s.id} value={s.id}>{s.name}{texts[s.id] ? " · 공지 있음" : ""}</option>)}
        </select>
      </label>
      <textarea name="notice" className="textarea" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={to === "all" ? "예: 이번 주는 금요일 밤 10시까지 ⑤ 숙제를 올려 주세요!" : "예: 설하야, ⑦ 다시 쓰기만 하면 다음 유닛이 열려!"} />
      <div className="row" style={{ justifyContent: "space-between", gap: 10 }}>
        <span className="small muted">{posted.length ? `올라간 공지: ${posted.map(([k]) => nameOf(k)).join(" · ")}` : "올라간 공지가 없어요"}</span>
        <span className="row" style={{ gap: 10 }}>
          {state?.msg && <span className="small" style={{ color: state.ok ? "var(--olive)" : "var(--red)" }}>{state.msg}</span>}
          <Submit empty={!text.trim() && !!texts[to]} />
        </span>
      </div>
    </form>
  );
}
