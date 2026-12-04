import Link from "next/link";
import { requireStudent } from "@/lib/auth";
import { checksOf, unitOf } from "@/lib/progress";
import { COMMON, isFresh, materialUrl, materialsFor } from "@/lib/materials";
import { PREP, PREP_KEY, PROOF5_PARTS } from "@/lib/steps";
import SubTop from "@/components/SubTop";
import PrepDone from "@/components/PrepDone";

export const dynamic = "force-dynamic";

const kb = (n: number | null) => (!n ? "" : n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);

/** 교재 준비: 이번 유닛 자료만 (예전 '교재 폴더' 메뉴 대신) */
export default async function PrepPage() {
  const me = await requireStudent();
  const unit = unitOf(me);
  const [all, checks] = await Promise.all([materialsFor(me), checksOf(me.id, unit.id)]);
  const mats = all.filter((m) => m.folder === unit.id || m.folder === COMMON);
  const urls = await Promise.all(mats.map(materialUrl));
  return (
    <div className="app">
      <SubTop back="/student" small={`${unit.id} · 시작 전 준비`} title={PREP.title} />
      <main className="main">
        <section className="card col">
          <span className="label" style={{ color: "var(--olive)" }}>이번 유닛 교재</span>
          {!mats.length && <div className="small muted">쌤이 이번 유닛 교재를 준비하고 있어요. 올라오면 여기에 보여요.</div>}
          {mats.map((m, i) => (
            <a key={m.id} href={urls[i] ?? "#"} target="_blank" rel="noreferrer" className="file">
              <span style={{ flex: 1, minWidth: 0 }}>
                <b>{m.title}</b>{isFresh(m) && <span className="newdot">NEW</span>}
                <span className="small muted" style={{ display: "block" }}>{m.folder === COMMON ? "공통 자료" : unit.id} · {kb(m.size)}</span>
              </span>
              <span className="go">받기</span>
            </a>
          ))}
        </section>
        <section className="card col" style={{ background: "var(--tint)", border: "none" }}>
          <span className="label" style={{ color: "var(--olive)" }}>이렇게 준비해요</span>
          <div style={{ fontSize: 15, lineHeight: 1.8 }}>
            1. 워크시트를 내려받아 인쇄해요.<br />
            2. 연필 · 지우개를 챙겨요.<br />
            3. ⑤ 숙제는 이번 유닛에서 한 과제를 모두 사진으로 올려요 (최대 10장): {PROOF5_PARTS.join(" · ")}
          </div>
        </section>
        <PrepDone unitId={unit.id} done={checks.has(PREP_KEY)} />
        <Link href="/student" className="btn ghost block">오늘 할 일로</Link>
      </main>
    </div>
  );
}
