"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteMaterial, moveMaterial } from "@/app/actions/content";

type Opt = { value: string; label: string; group: string };

/** 파일 한 줄: 다른 폴더로 옮기기 · 지우기 */
export default function MaterialRowActions({ id, folder, folders }: { id: string; isNew?: boolean; folder: string; folders: Opt[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const groups = Array.from(new Set(folders.map((f) => f.group)));
  return (
    <span className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
      <select
        className="select"
        aria-label="다른 폴더로 옮기기"
        value=""
        disabled={pending}
        onChange={(e) => {
          const to = e.target.value;
          if (to && to !== folder) start(async () => { await moveMaterial(id, to); router.refresh(); });
        }}
        style={{ fontSize: 13, minHeight: 36, padding: "0 8px", width: 130 }}
      >
        <option value="">{pending ? "옮기는 중…" : "폴더 옮기기"}</option>
        {groups.map((g) => (
          <optgroup key={g} label={g}>
            {folders.filter((f) => f.group === g && f.value !== folder).map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </optgroup>
        ))}
      </select>
      <button type="button" className="btn ghost sm" disabled={pending} onClick={() => { if (confirm("이 파일을 지울까요?")) start(async () => { await deleteMaterial(id); router.refresh(); }); }}>지우기</button>
    </span>
  );
}
