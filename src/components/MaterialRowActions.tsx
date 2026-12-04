"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteMaterial } from "@/app/actions/content";

export default function MaterialRowActions({ id }: { id: string; isNew?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <span className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
      <button type="button" className="btn ghost sm" disabled={pending} onClick={() => { if (confirm("이 파일을 지울까요?")) start(async () => { await deleteMaterial(id); router.refresh(); }); }}>지우기</button>
    </span>
  );
}
