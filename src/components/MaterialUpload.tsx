"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { materialUploadUrl, saveMaterial } from "@/app/actions/content";

const COMMON = "common";

/** 파일 이름에서 유닛 찾기: Olive_B-Unit09_… → B-Unit 9, S3-Unit01 → S3-Unit 1 */
export function unitFromName(name: string, folders: { value: string }[]): string | null {
  const m = name.match(/(B|S\d)[-_ ]?Unit[-_ ]?0*(\d+)/i);
  if (!m) return null;
  const id = `${m[1].toUpperCase()}-Unit ${Number(m[2])}`;
  return folders.find((f) => f.value === id || f.value.startsWith(id + " "))?.value ?? null;
}

type Opt = { value: string; label: string; group: string };

/**
 * 교재 올리기: 파일은 브라우저에서 바로 Supabase 저장소로 (여러 개 한꺼번에)
 * 유닛 폴더 = 그 유닛을 하는 학생에게 바로 보여요 · 공통 자료 = 쌤만 봐요 (정답지 등)
 */
export default function MaterialUpload({ folders, folder }: { folders: Opt[]; folder: string; students?: { id: string; name: string }[] }) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [target, setTarget] = useState(folder);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const groups = Array.from(new Set(folders.map((f) => f.group)));
  const label = (v: string) => folders.find((f) => f.value === v)?.label.split(" · ")[0] ?? v;
  // 파일 이름에 유닛이 있으면 그 유닛 폴더로, 없으면 아래에서 고른 폴더로
  const dest = (f: File) => (target === COMMON ? COMMON : unitFromName(f.name, folders) ?? target);

  const send = async () => {
    if (!files.length) return setMsg({ ok: false, text: "파일을 골라 주세요." });
    setBusy(true);
    setMsg(null);
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
    let ok = 0;
    for (const f of files) {
      const to = dest(f);
      const u = await materialUploadUrl(to, f.name);
      if ("error" in u) { setMsg({ ok: false, text: `${f.name}: ${u.error}` }); break; }
      const { error } = await sb.storage.from("materials").uploadToSignedUrl(u.path, u.token, f, { contentType: f.type || "application/pdf" });
      if (error) { setMsg({ ok: false, text: `${f.name}: 올리지 못했어요 (${error.message})` }); break; }
      const r = await saveMaterial({ path: u.path, title: f.name, size: f.size, folder: to, visible: to === COMMON ? "teacher" : "all", studentIds: [], isNew: false });
      if (r.error) { setMsg({ ok: false, text: `${f.name}: ${r.error}` }); break; }
      ok++;
    }
    setBusy(false);
    if (ok === files.length) {
      setMsg({ ok: true, text: `${ok}개 올렸어요.` });
      setFiles([]);
    }
    router.refresh();
  };

  return (
    <div className="card col">
      <h2 style={{ fontSize: 18 }}>교재 올리기</h2>
      <label className="drop">
        <input type="file" multiple accept=".pdf,image/*,.doc,.docx,.ppt,.pptx,.xlsx,.mp3" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} style={{ display: "none" }} />
        <b>{files.length ? `${files.length}개 골랐어요` : "눌러서 파일 고르기 (여러 개 가능)"}</b>
        <span className="small muted">{files.length ? "아래에서 들어갈 폴더를 확인해요" : "PDF · 사진 · 문서 · mp3"}</span>
      </label>
      {files.length > 0 && (
        <div className="col" style={{ gap: 4 }}>
          {files.map((f) => {
            const to = dest(f);
            const auto = to !== target;
            return (
              <div key={f.name} className="row small" style={{ gap: 6, flexWrap: "nowrap" }}>
                <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name}</span>
                <span>→</span>
                <b className={`chip ${auto ? "warn" : ""}`}>{label(to)}{auto ? " · 파일 이름 보고" : ""}</b>
              </div>
            );
          })}
        </div>
      )}
      <div>
        <label className="field"><span>폴더</span>
          <select className="select" value={target} onChange={(e) => setTarget(e.target.value)} style={{ fontSize: 15 }}>
            {groups.map((g) => (
              <optgroup key={g} label={g}>
                {folders.filter((f) => f.group === g).map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      <div className="small muted">{target === COMMON ? "공통 자료는 쌤만 봐요 (정답지 등)." : "이 유닛을 하고 있는 학생의 '교재 준비'에 바로 보여요. 파일 이름에 B-Unit09 · S3-Unit01처럼 유닛이 있으면 그 유닛 폴더로 알아서 들어가요."}</div>
      <button type="button" className="btn" disabled={busy} onClick={send}>{busy ? "올리는 중…" : "올리기"}</button>
      {msg && <div className={`bubble ${msg.ok ? "ok" : "no"}`}>{msg.text}</div>}
    </div>
  );
}
