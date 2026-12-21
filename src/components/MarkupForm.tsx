"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { correctProof } from "@/app/actions/teacher";

type Tool = "pen" | "pencil" | "hl" | "circle" | "text" | "eraser";
const TOOLS: { k: Tool; label: string; key: string }[] = [
  { k: "pen", label: "펜", key: "P" },
  { k: "pencil", label: "색연필", key: "C" },
  { k: "hl", label: "형광펜", key: "H" },
  { k: "circle", label: "동그라미", key: "O" },
  { k: "text", label: "글자", key: "T" },
  { k: "eraser", label: "지우개", key: "E" },
];
const INK = [
  { c: "#C62828", label: "빨강" },
  { c: "#1565C0", label: "파랑" },
  { c: "#2E7D32", label: "초록" },
  { c: "#1E2A0E", label: "검정" },
];
const HL = [
  { c: "#FFE600", label: "노랑" },
  { c: "#FF7AB6", label: "분홍" },
  { c: "#5BC8FF", label: "하늘" },
];
type Pt = { x: number; y: number };

/** 색연필 결: 작은 점이 흩뿌려진 무늬를 만들어 선 색으로 써요 */
const patternCache = new Map<string, CanvasPattern>();
function pencilPattern(ctx: CanvasRenderingContext2D, color: string) {
  const hit = patternCache.get(color);
  if (hit) return hit;
  const t = document.createElement("canvas");
  t.width = t.height = 64;
  const g = t.getContext("2d")!;
  g.fillStyle = color;
  for (let i = 0; i < 1500; i++) {
    g.globalAlpha = 0.2 + Math.random() * 0.8;
    g.fillRect(Math.random() * 64, Math.random() * 64, 1 + Math.random() * 1.8, 1 + Math.random() * 1.8);
  }
  const p = ctx.createPattern(t, "repeat")!;
  patternCache.set(color, p);
  return p;
}

/** 점들을 부드러운 곡선으로 (점 사이 가운데를 지나는 2차 곡선) */
function smoothPath(ctx: CanvasRenderingContext2D, pts: Pt[], closed = false) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length < 3) {
    for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
    if (pts.length === 1) ctx.lineTo(pts[0].x + 0.1, pts[0].y);
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const l = pts[pts.length - 1];
  const f = pts[0];
  // 손으로 그린 동그라미가 처음 자리로 돌아오면 이음매도 둥글게 닫아요
  const span = Math.max(...pts.map((p) => Math.hypot(p.x - f.x, p.y - f.y)));
  if (closed && pts.length > 8 && Math.hypot(l.x - f.x, l.y - f.y) < span * 0.25) {
    const n = pts.length;
    ctx.beginPath();
    const mid = (a: Pt, b: Pt) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const m0 = mid(pts[n - 1], pts[0]);
    ctx.moveTo(m0.x, m0.y);
    for (let i = 0; i < n; i++) {
      const m = mid(pts[i], pts[(i + 1) % n]);
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, m.x, m.y);
    }
    return;
  }
  ctx.lineTo(l.x, l.y);
}

/**
 * 사진 위에 바로 첨삭 → 학생 화면에 원본 / 첨삭본 나란히
 * - 도구 막대 · 한마디 칸은 화면을 따라 내려와요 (긴 사진을 내려가며 첨삭해도 위로 올라갈 필요 없음)
 * - 펜 · 색연필 · 형광펜(반투명) · 동그라미(끌어서 둥글게) · 글자 · 지우개, 색 4가지
 * - 지금 긋는 한 획은 위쪽 그림판에만 그리고, 손을 떼면 첨삭 그림에 붙여요
 * - 단축키: P 펜 · C 색연필 · H 형광펜 · O 동그라미 · T 글자 · E 지우개 · Ctrl+Z 되돌리기
 */
export default function MarkupForm({ proofId, photoUrl, oldMarkup, oldComment, redo = false }: { proofId: string; photoUrl: string; oldMarkup: string | null; oldComment: string | null; redo?: boolean }) {
  const router = useRouter();
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef<HTMLCanvasElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const drawing = useRef(false);
  const undo = useRef<ImageData[]>([]);
  const path = useRef<Pt[]>([]);
  const start = useRef<Pt | null>(null);
  const [tool, setTool] = useState<Tool>("pen");
  const [ink, setInk] = useState(INK[0].c);
  const [hl, setHl] = useState(HL[0].c);
  const [memo, setMemo] = useState<{ x: number; y: number; left: number; top: number } | null>(null);
  const [memoText, setMemoText] = useState("");
  const [drew, setDrew] = useState(false);
  const memoBox = useRef<HTMLTextAreaElement>(null);
  const [comment, setComment] = useState(oldComment ?? "");
  const [busy, setBusy] = useState(false);

  // 메모 칸이 열리면 바로 글자를 쓸 수 있게 (누른 직후의 마우스 동작이 끝난 다음에 포커스)
  useEffect(() => {
    if (!memo) return;
    const t = setTimeout(() => memoBox.current?.focus(), 30);
    return () => clearTimeout(t);
  }, [memo]);

  /** 그림판 크기를 사진 원본 크기에 맞춰요 (사진이 먼저 다 받아져 있어도) */
  const fit = () => {
    const c = canvas.current, l = live.current, im = photo.current;
    if (!c || !l || !im || !im.naturalWidth || c.width === im.naturalWidth) return;
    c.width = l.width = im.naturalWidth;
    c.height = l.height = im.naturalHeight;
  };
  useEffect(() => { if (photo.current?.complete) fit(); }, []);

  const doUndo = () => {
    const c = canvas.current;
    const last = undo.current.pop();
    if (c && last) c.getContext("2d")!.putImageData(last, 0, 0);
  };

  // 단축키 (글자를 쓰는 중에는 꺼져요)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); doUndo(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = TOOLS.find((x) => x.key === e.key.toUpperCase());
      if (t) setTool(t.k);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pos = (e: { clientX: number; clientY: number }) => {
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height, left: e.clientX - r.left, top: e.clientY - r.top };
  };
  const scale = () => canvas.current!.width / 800;

  /** 지금 긋는 한 획만 위쪽 그림판에 다시 그려요 (형광펜이 한 획 안에서 겹쳐도 진해지지 않게) */
  const drawLive = () => {
    const l = live.current!;
    const ctx = l.getContext("2d")!;
    ctx.clearRect(0, 0, l.width, l.height);
    const pts = path.current;
    if (!pts.length) return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (tool === "circle") {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4.5 * scale();
      const a = start.current!, b = pts[pts.length - 1];
      ctx.beginPath();
      ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(Math.abs(b.x - a.x) / 2, 1), Math.max(Math.abs(b.y - a.y) / 2, 1), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      if (tool === "hl") {
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = hl;
        ctx.lineWidth = 24 * scale();
        ctx.lineCap = "butt";
      } else if (tool === "pencil") {
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = pencilPattern(ctx, ink);
        ctx.lineWidth = 7 * scale();
      } else {
        ctx.strokeStyle = ink;
        ctx.lineWidth = 4.5 * scale();
      }
      smoothPath(ctx, pts, tool !== "hl" && !drawing.current);
      ctx.stroke();
    }
    ctx.restore();
  };

  /** 손을 떼면 위쪽 그림판의 한 획을 첨삭 그림에 붙여요 */
  const commitLive = () => {
    const l = live.current!;
    canvas.current!.getContext("2d")!.drawImage(l, 0, 0);
    l.getContext("2d")!.clearRect(0, 0, l.width, l.height);
  };

  /** 지우개는 첨삭 그림에서만 지워요 (사진은 그대로) */
  const eraseTo = (a: Pt, b: Pt) => {
    const ctx = canvas.current!.getContext("2d")!;
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.lineWidth = 28 * scale();
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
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
      const w = Math.max(...lines.map((ln) => ctx.measureText(ln).width));
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(memo.x - size * 0.2, memo.y - size * 0.15, w + size * 0.4, lines.length * size * 1.25 + size * 0.2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = ink;
      lines.forEach((ln, i) => ctx.fillText(ln, memo.x, memo.y + i * size * 1.25));
      ctx.restore();
      setDrew(true);
    }
    setMemo(null);
    setMemoText("");
  };

  const endStroke = () => {
    if (!drawing.current) return;
    drawing.current = false;
    if (tool !== "eraser") { drawLive(); commitLive(); }
    path.current = [];
    start.current = null;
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

  const swatch = (c: string, on: boolean, label: string, onClick: () => void) => (
    <button key={c} type="button" title={label} aria-label={label} onClick={onClick}
      style={{ width: 24, height: 24, borderRadius: "50%", background: c, border: on ? "3px solid #4CC3A8" : "2px solid #fff", boxShadow: "0 0 0 1px #bbb", cursor: "pointer", flex: "0 0 auto", padding: 0 }} />
  );

  return (
    <div className="side2" style={{ gridTemplateColumns: "minmax(0, 1fr) 340px", alignItems: "start" }}>
      <div className="card col">
        {/* 도구 막대: 화면을 따라 내려와요 */}
        <div className="mk-bar">
          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            {TOOLS.map((t) => (
              <button key={t.k} type="button" title={`단축키 ${t.key}`} className={`btn sm ${tool === t.k ? "" : "ghost"}`} onClick={() => { if (memo) commitMemo(); setTool(t.k); }}>
                {t.k === "hl" && <span style={{ display: "inline-block", width: 14, height: 10, background: hl, opacity: 0.55, borderRadius: 2, marginRight: 4 }} />}
                {t.k === "circle" && <span style={{ display: "inline-block", width: 11, height: 11, border: `2px solid ${ink}`, borderRadius: "50%", marginRight: 4 }} />}
                {t.label}
              </button>
            ))}
            <span className="mk-sep" />
            {tool === "hl"
              ? HL.map((h) => swatch(h.c, hl === h.c, h.label, () => setHl(h.c)))
              : tool !== "eraser" && INK.map((i) => swatch(i.c, ink === i.c, i.label, () => setInk(i.c)))}
            <span className="mk-sep" />
            <button type="button" className="btn ghost sm" title="Ctrl + Z" onClick={doUndo}>되돌리기</button>
            <button type="button" className="btn ghost sm" onClick={() => { const c = canvas.current!; undo.current.push(c.getContext("2d")!.getImageData(0, 0, c.width, c.height)); c.getContext("2d")!.clearRect(0, 0, c.width, c.height); setMemo(null); }}>모두 지우기</button>
          </div>
          <div className="small muted" style={{ marginTop: 4 }}>
            {tool === "text" ? "메모할 자리를 누르고 써요 · Enter로 넣기 · Shift + Enter 줄 바꿈" : tool === "circle" ? "동그라미 칠 곳을 대각선으로 끌어요" : tool === "eraser" ? "문지르면 첨삭만 지워져요 (사진은 그대로)" : "단축키 P 펜 · C 색연필 · H 형광펜 · O 동그라미 · T 글자 · E 지우개 · Ctrl+Z 되돌리기"}
          </div>
        </div>
        <div className="photo" style={{ position: "relative" }}>
          <img ref={photo} src={photoUrl} alt="학생 원본" onLoad={fit} />
          {oldMarkup && <img className="overlay" src={oldMarkup} alt="" />}
          <canvas ref={canvas} className="overlay" style={{ pointerEvents: "none" }} />
          <canvas
            ref={live}
            className="overlay"
            style={{ touchAction: "none", cursor: tool === "text" ? "text" : tool === "eraser" ? "cell" : "crosshair" }}
            onPointerDown={(e) => {
              fit();
              const p = pos(e);
              if (tool === "text") {
                // 누른 뒤 마우스 동작이 메모 칸의 포커스를 빼앗지 않게
                e.preventDefault();
                if (memo) commitMemo();
                setMemo({ x: p.x, y: p.y, left: p.left, top: p.top });
                return;
              }
              try { (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId); } catch {}
              const c = canvas.current!;
              undo.current.push(c.getContext("2d")!.getImageData(0, 0, c.width, c.height));
              if (undo.current.length > 25) undo.current.shift();
              drawing.current = true;
              start.current = { x: p.x, y: p.y };
              path.current = [{ x: p.x, y: p.y }];
              if (tool !== "eraser") drawLive();
              setDrew(true);
            }}
            onPointerMove={(e) => {
              if (!drawing.current) return;
              // 빠르게 움직여도 점을 놓치지 않게 (브라우저가 모아 둔 점까지 모두)
              const ne = e.nativeEvent as PointerEvent;
              const list = typeof ne.getCoalescedEvents === "function" ? ne.getCoalescedEvents() : [];
              const evs = list.length ? list : [ne];
              for (const ev of evs) {
                const p = pos(ev);
                const prev = path.current[path.current.length - 1];
                if (tool === "eraser") eraseTo(prev, p);
                path.current.push({ x: p.x, y: p.y });
              }
              if (tool !== "eraser") drawLive();
            }}
            onPointerUp={endStroke}
            onPointerCancel={endStroke}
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
              style={{ position: "absolute", left: memo.left, top: memo.top, minWidth: 160, maxWidth: "60%", font: "700 15px 'Noto Sans KR', sans-serif", color: ink, background: "rgba(255,255,255,.95)", border: "2px solid #4CC3A8", borderRadius: 6, padding: "2px 6px", resize: "none", zIndex: 5 }}
            />
          )}
        </div>
      </div>
      {/* 한마디 · 보내기도 화면을 따라 내려와요 */}
      <aside className="card col" style={{ position: "sticky", top: 12 }}>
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
