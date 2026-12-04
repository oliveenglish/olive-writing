"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { correctProof } from "@/app/actions/teacher";

type Tool = "red" | "black" | "hl" | "text";
const TOOLS: { k: Tool; label: string }[] = [
  { k: "red", label: "빨강" },
  { k: "black", label: "검정" },
  { k: "hl", label: "형광펜" },
  { k: "text", label: "글자 메모" },
];
const PEN: Record<"red" | "black", string> = { red: "#B3261E", black: "#1E2A0E" };

/**
 * 사진 위에 바로 첨삭 → 학생 화면에 원본 / 첨삭본 나란히
 * - 빨강 · 검정: 펜
 * - 형광펜: 반투명 노랑 (글자가 비쳐 보여요 · 한 획 안에서는 겹쳐도 진해지지 않아요)
 * - 글자 메모: 사진을 누른 자리에 글자를 써 넣어요 (Enter로 넣기 · Esc로 취소)
 */
export default function MarkupForm({ proofId, photoUrl, oldMarkup, oldComment, redo = false }: { proofId: string; photoUrl: string; oldMarkup: string | null; oldComment: string | null; redo?: boolean }) {
  const router = useRouter();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const undo = useRef<ImageData[]>([]);
  const path = useRef<{ x: number; y: number }[]>([]);
  const [tool, setTool] = useState<Tool>("red");
  const [textColor, setTextColor] = useState<"red" | "black">("red");
  const [memo, setMemo] = useState<{ x: number; y: number; left: number; top: number } | null>(null);
  const [memoText, setMemoText] = useState("");
  const [drew, setDrew] = useState(false);
  const memoBox = useRef<HTMLTextAreaElement>(null);
  // 메모 칸이 열리면 바로 글자를 쓸 수 있게 (누른 직후의 마우스 동작이 끝난 다음에 포커스)
  useEffect(() => {
    if (!memo) return;
    const t = setTimeout(() => memoBox.current?.focus(), 30);
    return () => clearTimeout(t);
  }, [memo]);
  const [comment, setComment] = useState(oldComment ?? "");
  const [busy, setBusy] = useState(false);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height, left: e.clientX - r.left, top: e.clientY - r.top };
  };
  const scale = () => canvas.current!.width / 800;

  /** 지금 긋는 한 획을 처음부터 다시 그려요 (형광펜이 겹쳐도 진해지지 않게) */
  const redrawStroke = () => {
    const c = canvas.current!;
    const ctx = c.getContext("2d")!;
    const base = undo.current[undo.current.length - 1];
    if (base) ctx.putImageData(base, 0, 0);
    const pts = path.current;
    if (!pts.length) return;
    ctx.save();
    ctx.lineCap = tool === "hl" ? "butt" : "round";
    ctx.lineJoin = "round";
    if (tool === "hl") {
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = "#FFE600";
      ctx.lineWidth = 24 * scale();
    } else {
      ctx.strokeStyle = PEN[tool as "red" | "black"];
      ctx.lineWidth = 5 * scale();
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
    if (pts.length === 1) ctx.lineTo(pts[0].x + 0.1, pts[0].y);
    ctx.stroke();
    ctx.restore();
  };

  const commitMemo = () => {
    if (memo && memoText.trim()) {
      const c = canvas.current!;
      const ctx = c.getContext("2d")!;
      undo.current.push(ctx.getImageData(0, 0, c.width, c.height));
      const size = Math.round(22 * scale());
      ctx.save();
      ctx.font = `bold ${size}px "Noto Sans KR", sans-serif`;
      ctx.textBaseline = "top";
      const lines = memoText.trim().split("\n");
      // 글자 뒤에 흰 바탕을 살짝 깔아 사진 위에서도 잘 읽혀요
      const w = Math.max(...lines.map((l) => ctx.measureText(l).width));
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(memo.x - size * 0.2, memo.y - size * 0.15, w + size * 0.4, lines.length * size * 1.25 + size * 0.2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = PEN[textColor];
      lines.forEach((l, i) => ctx.fillText(l, memo.x, memo.y + i * size * 1.25));
      ctx.restore();
      setDrew(true);
    }
    setMemo(null);
    setMemoText("");
  };

  async function send() {
    if (memo) commitMemo();
    setBusy(true);
    const fd = new FormData();
    fd.append("comment", comment);
    if (drew && canvas.current) {
      const blob: Blob = await new Promise((res) => canvas.current!.toBlob((b) => res(b!), "image/png"));
      fd.append("markup", new File([blob], "markup.png", { type: "image/png" }));
    }
    await correctProof(proofId, fd);
    setBusy(false);
    router.push("/teacher/proofs");
    router.refresh();
  }

  return (
    <div className="side2" style={{ gridTemplateColumns: "minmax(0, 1fr) 340px", alignItems: "start" }}>
      <div className="card col">
        <div className="row small" style={{ gap: 6 }}>
          {TOOLS.map((t) => (
            <button key={t.k} type="button" className={`btn sm ${tool === t.k ? "" : "ghost"}`} onClick={() => { if (memo) commitMemo(); setTool(t.k); }}>
              {t.k === "hl" && <span style={{ display: "inline-block", width: 14, height: 10, background: "rgba(255,230,0,.55)", borderRadius: 2, marginRight: 4 }} />}
              {t.label}
            </button>
          ))}
          {tool === "text" && (
            <span className="row" style={{ gap: 4 }}>
              글자 색
              {(["red", "black"] as const).map((k) => (
                <button key={k} type="button" aria-label={k === "red" ? "빨강 글자" : "검정 글자"} onClick={() => setTextColor(k)}
                  style={{ width: 22, height: 22, borderRadius: "50%", background: PEN[k], border: textColor === k ? "3px solid #4CC3A8" : "2px solid #fff", boxShadow: "0 0 0 1px #ccc", cursor: "pointer" }} />
              ))}
            </span>
          )}
          <button type="button" className="btn ghost sm" onClick={() => { const c = canvas.current!; const last = undo.current.pop(); if (last) c.getContext("2d")!.putImageData(last, 0, 0); }}>되돌리기</button>
          <button type="button" className="btn ghost sm" onClick={() => { const c = canvas.current!; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); undo.current = []; setMemo(null); }}>모두 지우기</button>
        </div>
        {tool === "text" && <div className="small muted">메모할 자리를 누르고 글자를 써요. Enter로 넣고, 줄을 바꾸려면 Shift + Enter.</div>}
        <div className="photo" style={{ position: "relative" }}>
          <img
            src={photoUrl}
            alt="학생 원본"
            onLoad={(e) => {
              const c = canvas.current!;
              const im = e.currentTarget as HTMLImageElement;
              if (c.width === im.naturalWidth) return;
              c.width = im.naturalWidth;
              c.height = im.naturalHeight;
            }}
          />
          {oldMarkup && <img className="overlay" src={oldMarkup} alt="" />}
          <canvas
            ref={canvas}
            className="overlay"
            style={{ touchAction: "none", cursor: tool === "text" ? "text" : "crosshair" }}
            onPointerDown={(e) => {
              const p = pos(e);
              if (tool === "text") {
                // 누른 뒤 마우스 동작이 메모 칸의 포커스를 빼앗지 않게
                e.preventDefault();
                if (memo) commitMemo();
                setMemo({ x: p.x, y: p.y, left: p.left, top: p.top });
                return;
              }
              const c = canvas.current!;
              undo.current.push(c.getContext("2d")!.getImageData(0, 0, c.width, c.height));
              drawing.current = true;
              path.current = [{ x: p.x, y: p.y }];
              redrawStroke();
              setDrew(true);
            }}
            onPointerMove={(e) => {
              if (!drawing.current) return;
              const p = pos(e);
              path.current.push({ x: p.x, y: p.y });
              redrawStroke();
            }}
            onPointerUp={() => { drawing.current = false; path.current = []; }}
            onPointerLeave={() => { drawing.current = false; path.current = []; }}
          />
          {memo && (
            <textarea
              ref={memoBox}
              value={memoText}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => setMemoText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); commitMemo(); }
                if (e.key === "Escape") { setMemo(null); setMemoText(""); }
              }}
              onBlur={() => { if (memoText.trim()) commitMemo(); }}
              rows={Math.max(1, memoText.split("\n").length)}
              placeholder="메모 쓰기"
              style={{ position: "absolute", left: memo.left, top: memo.top, minWidth: 160, maxWidth: "60%", font: "700 15px 'Noto Sans KR', sans-serif", color: PEN[textColor], background: "rgba(255,255,255,.95)", border: "2px solid #4CC3A8", borderRadius: 6, padding: "2px 6px", resize: "none", zIndex: 5 }}
            />
          )}
        </div>
      </div>
      <aside className="card col">
        <label className="field">
          <span>학생에게 한마디</span>
          <textarea className="textarea" style={{ fontSize: 15, minHeight: 140 }} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="예: 주인공이 여러 명이면 are, 한 명이면 is예요. 두 문장만 고쳐서 다시 써 봐요!" />
        </label>
        <div className="small muted">{redo ? "보내면 학생에게 '빨간 펜 첨삭 · 다시 써 와요' 알림이 가고, 첨삭을 보고 워크북의 '다시 쓰기' 종이에 한 번 더 써서 올려요." : "보내면 학생 ⑦ 칸이 열리고, 첨삭을 보고 워크북의 '다시 쓰기' 종이에 다시 써서 올려요."}</div>
        <button className="btn" disabled={busy} onClick={send}>{busy ? "보내는 중…" : redo ? "첨삭 보내기 · 다시 써 와요" : "학생에게 보내기"}</button>
      </aside>
    </div>
  );
}
