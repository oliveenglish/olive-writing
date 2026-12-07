/** 화면을 불러오는 동안 바로 보이는 표시 (버튼을 눌렀는지 바로 알 수 있게) */
export default function Loading({ full = false }: { full?: boolean }) {
  return (
    <div className={`loadwrap ${full ? "full" : ""}`} role="status" aria-live="polite">
      <div className="loadbar"><span /></div>
      <div className="loadcards">
        <div className="loadcard" />
        <div className="loadcard" />
        <div className="loadcard short" />
      </div>
      <span className="small muted">불러오는 중…</span>
    </div>
  );
}
