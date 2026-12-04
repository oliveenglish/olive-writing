"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { uploadProof } from "@/app/actions/student";
import { PROOF5_PARTS, PROOF_MAX } from "@/lib/steps";
import { ICamera } from "./Icons";

type Piece = { file: File; label?: string };

/**
 * 사진 여러 장을 위아래로 이어 붙여 한 장으로 (쌤이 한 번에 보고, 빨간 펜도 한 장에)
 * 칸 이름이 있으면 사진마다 위에 이름 띠를 붙여요 (쌤이 어느 쪽인지 바로 알게).
 * Vercel 한 번에 보낼 수 있는 크기(4.5MB) 안으로 들어오게 크기 · 화질을 줄여 가며 만들어요.
 */
async function stitch(pieces: Piece[]): Promise<File> {
  const bmps = await Promise.all(pieces.map((p) => createImageBitmap(p.file)));
  const labeled = pieces.some((p) => p.label);
  const LIMIT = 3.6 * 1024 * 1024;
  // 사진이 많을수록 폭을 줄여요 (휴대폰 브라우저 그림판 크기 한도 · 4.5MB 한도)
  let maxW = pieces.length > 6 ? 900 : pieces.length > 3 ? 1100 : 1300;
  let q = 0.82;
  for (let tries = 0; tries < 8; tries++) {
    const w = Math.min(maxW, Math.max(...bmps.map((b) => b.width)));
    const band = labeled ? Math.round(w * 0.05) : 0;
    const hs = bmps.map((b) => Math.round(b.height * (w / b.width)));
    const gap = bmps.length > 1 ? 16 : 0;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = hs.reduce((a, b) => a + b + band, 0) + gap * (bmps.length - 1);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    let y = 0;
    bmps.forEach((b, k) => {
      if (band) {
        ctx.fillStyle = "#0F2A3D";
        ctx.fillRect(0, y, w, band);
        ctx.fillStyle = "#ffffff";
        ctx.font = `bold ${Math.round(band * 0.55)}px sans-serif`;
        ctx.textBaseline = "middle";
        ctx.fillText(`${k + 1}. ${pieces[k].label ?? ""}`, Math.round(band * 0.4), y + band / 2);
        y += band;
      }
      ctx.drawImage(b, 0, y, w, hs[k]);
      y += hs[k] + gap;
    });
    const blob: Blob = await new Promise((res) => c.toBlob((b) => res(b!), "image/jpeg", q));
    if (blob.size <= LIMIT || tries === 7) return new File([blob], "proof.jpg", { type: "image/jpeg" });
    if (q > 0.6) q -= 0.1;
    else maxW = Math.round(maxW * 0.85);
  }
  throw new Error("too big");
}

export default function ProofUpload({ unitId, step, again }: { unitId: string; step: number; again?: boolean }) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const send = async (pieces: Piece[]) => {
    setBusy(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append("photo", await stitch(pieces));
      const r = await uploadProof(unitId, step, fd);
      setMsg(r.message);
      if (r.ok) { setFiles([]); router.refresh(); }
    } catch {
      setMsg("사진을 올리지 못했어요. 다시 해 봐요.");
    }
    setBusy(false);
  };

  const urls = files.map((f) => URL.createObjectURL(f));
  return (
    <div className="col">
      {step === 5 && (
        <div className="bubble" style={{ background: "var(--warnbg)", color: "var(--warnink)", lineHeight: 1.6 }}>
          이번 유닛에서 한 과제를 <b>모두</b> 올려요: {PROOF5_PARTS.join(" · ")}
        </div>
      )}
      {files.length > 0 && (
        <div className="thumbs">
          {urls.map((u, k) => <img key={k} src={u} alt={`올릴 사진 ${k + 1}`} />)}
        </div>
      )}
      <label className="btn ghost block" style={{ cursor: "pointer" }}>
        <ICamera size={20} />
        {files.length ? `사진 더 넣기 (최대 ${PROOF_MAX}장)` : again ? "'다시 쓰기' 종이 사진 올리기" : "사진 찍기 · 고르기"}
        <input type="file" accept="image/*" multiple hidden onChange={(e) => { setFiles([...files, ...Array.from(e.target.files ?? [])].slice(0, PROOF_MAX)); setMsg(null); e.target.value = ""; }} />
      </label>
      {files.length > 0 && (
        <div className="grid2">
          <button type="button" className="btn ghost" disabled={busy} onClick={() => setFiles([])}>다시 고르기</button>
          <button type="button" className="btn" disabled={busy} onClick={() => send(files.map((file) => ({ file })))}>{busy ? "보내는 중…" : `쌤에게 보내기 (${files.length}장)`}</button>
        </div>
      )}
      {msg && <div className="bubble ok">{msg}</div>}
    </div>
  );
}
