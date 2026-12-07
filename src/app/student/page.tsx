import Link from "next/link";
import { requireStudent } from "@/lib/auth";
import { checksOf, feedbackText, guideOf, videosOf, latestProofs, noticeFor, signedUrl, stepStates, unitOf, unseenFeedback } from "@/lib/progress";
import { getUnit, setCount, wordsOf } from "@/lib/content";
import { NUM, ORDER, SENT_ACTS, STEPS, WORD_ACTS, circ, sentKey, stepInfo, wordKey, type StepState } from "@/lib/steps";
import { embedUrl, materialsFor } from "@/lib/materials";
import { ICheck } from "@/components/Icons";
import StudentShell from "@/components/StudentShell";
import VideoDone from "@/components/VideoDone";

export const dynamic = "force-dynamic";

export default async function StudentHome() {
  const me = await requireStudent();
  const unit = unitOf(me);
  const [states, fresh, guide, checks, proofs, mats, notice] = await Promise.all([
    stepStates(me.id, unit.id),
    unseenFeedback(me.id),
    guideOf(unit.id),
    checksOf(me.id, unit.id),
    latestProofs(me.id, unit.id),
    materialsFor(me),
    noticeFor(me),
  ]);
  const st = new Map(states.map((s) => [s.n, s]));
  const done = states.filter((s) => s.status === "done").length;
  const next = states.find((s) => s.status !== "done" && s.status !== "wait" && s.status !== "locked")?.n;
  const sets = setCount(unit.id);
  const totalWords = wordsOf(unit.id).length;
  const p5 = proofs.get(5);
  const [p5Photo, p5Markup] = await Promise.all([signedUrl(p5?.photo_path), signedUrl(p5?.markup_path)]);
  const vids = videosOf(guide);
  const unitMats = mats;

  const href = (n: number): string | null => {
    if (n === 0) return "/student/prep";
    if (n === 1) return "/student/words";
    if (n === 5 || n === 7) return `/student/proof/${n}`;
    if (n === 3) return "#video";
    if (n === 4) return "/student/sentences";
    if (n === 6) return p5 && p5.status === "returned" ? `/student/feedback/${p5.id}` : null;
    return null;
  };
  const chip = (s: StepState) => {
    if (s.status === "done") return <span className="chip">완료</span>;
    if (s.status === "wait") return <span className="chip gray">{s.note}</span>;
    if (s.status === "again") return <span className="chip red">다시 써요</span>;
    if (s.status === "new") return <span className="chip red">첨삭 도착</span>;
    if (s.status === "locked") return <span className="chip gray">잠김</span>;
    if (s.status === "doing") return <span className="go">이어서</span>;
    return <span className={s.n === next ? "go" : "go ghost"}>하기</span>;
  };
  const WHERE: Record<string, string> = { 준비: "w-book", 앱: "w-app", 워크북: "w-book", 영상: "w-video", 첨삭: "w-fb" };
  const row = (s: StepState) => {
    const step = stepInfo(s.n);
    const cls = `task ${s.status === "done" ? "done" : s.status === "again" || s.status === "new" ? "again" : s.status === "locked" ? "locked" : s.n === next ? "next" : ""}`;
    const inner = (
      <>
        <span className="num">{s.status === "done" ? <ICheck /> : NUM[s.n]}</span>
        <span className={`where ${WHERE[step.where]}`}>{step.where}</span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span className="tt">{step.title}{s.fresh && <span className="newdot">NEW</span>}</span>
          <span className="nn">{s.note || step.sub}</span>
        </span>
        {chip(s)}
      </>
    );
    const h = href(s.n);
    if (!h || s.status === "locked") return <div key={s.n} className={cls}>{inner}</div>;
    return <Link key={s.n} href={h} className={cls}>{inner}</Link>;
  };
  const setDone = (prefix: "w" | "s", set: number) =>
    (prefix === "w" ? WORD_ACTS : SENT_ACTS).filter((a) => checks.has(prefix === "w" ? wordKey(set, a.key) : sentKey(set, a.key))).length;

  const now = NUM[states.find((x) => x.status !== "done")?.n ?? 7];
  return (
    <StudentShell me={me} on="home" done={done}>
      <header className="shead">
        <div className="col" style={{ gap: 4 }}>
          <span className="small muted">{unit.id} · {unit.topic}</span>
          <h1>안녕, {me.nickname || me.name}! 오늘 할 과제를 확인해요</h1>
        </div>
        <span className="spill">{unit.id} · 7단계 중 {now}단계</span>
      </header>
        {notice.map((n, i) => (
          <section key={i} className="tnotice">
            <span className="spill teal">{n.mine ? "나에게" : "공지"}</span>
            <div className="tnotice-body">{n.text}</div>
          </section>
        ))}
        {fresh.length > 0 && (
          <section className="notice">
            <div className="row" style={{ gap: 8, fontWeight: 900, color: "var(--head)" }}>
              <span className="bell">🔔</span> 쌤 피드백 {fresh.length}개 도착
            </div>
            {fresh.map((p) => {
              const t = feedbackText(p);
              return (
                <Link key={p.id} href={`/student/feedback/${p.id}`} className={`fb ${t.tone}`}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="tt">{t.title}</span>
                    <span className="nn">{(getUnit(p.unit_id)?.id ?? p.unit_id)} · {circ(p.step)} {STEPS[p.step - 1].title}{p.comment ? ` · 쌤: ${p.comment}` : ""}</span>
                  </span>
                  <span className="go">보기</span>
                </Link>
              );
            })}
          </section>
        )}

        {/* 과제 목록 */}
        <section className="scard col">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2 className="sh2">과제 목록 · {unit.id}</h2>
            <span className="row" style={{ gap: 6 }}><span className="spill dark">해야 할 과제 {7 - done}</span><span className="spill line">완료 {done}</span></span>
          </div>
          <div className="tasks">{states.map(row)}</div>
          <details className="howto">
            <summary>한 유닛 공부 순서 자세히 보기</summary>
            <ol className="howlist">
              {ORDER.map(stepInfo).map((s) => (
                <li key={s.n} className={WHERE[s.where]}>
                  <b className="hw">{NUM[s.n]} {s.where}</b>
                  <b className="ht">{s.title.replace("앱 ", "").replace("워크북 ", "")}</b>
                  <span className="hr">{s.rule}</span>
                </li>
              ))}
            </ol>
          </details>
          {done === 7 && <div className="bubble ok">이번 유닛 끝! 쌤이 다시 쓰기를 확인하면 다음 유닛이 열려요.</div>}
        </section>

        {/* 한 화면 학습 칸 */}
        <div className="homegrid">
          <section className="scard col">
            <div className="row" style={{ justifyContent: "space-between" }}><h2 className="sh2">② 단어 학습</h2><span className="small muted">단어 {totalWords}개</span></div>
            {Array.from({ length: sets }, (_, i) => i + 1).map((s) => (
              <div key={s} className="row" style={{ flexWrap: "nowrap" }}>
                <span className="small" style={{ width: 52, fontWeight: 800 }}>Set {s}</span>
                <div className="pbar" style={{ flex: 1 }}><span style={{ width: `${(setDone("w", s) / WORD_ACTS.length) * 100}%` }} /></div>
                <span className="small muted">{setDone("w", s)} / {WORD_ACTS.length}</span>
              </div>
            ))}
            <div className="small muted">플래시 카드 → 매칭 게임 → 단어 고르기 → 뜻 고르기</div>
            <Link href="/student/words" className="btn sm">{st.get(1)?.status === "done" ? "다시 보기" : "단어 학습하러 가기"}</Link>
          </section>

          <section id="video" className={`scard col ${vids.length > 1 ? "vtall" : ""}`}>
            <div className="row" style={{ justifyContent: "space-between" }}><h2 className="sh2">③ 영상 강의</h2>{vids.length > 1 && <span className="small muted">문법 → 글쓰기 순서로 봐요</span>}</div>
            {!vids.length && <div className="bubble" style={{ background: "var(--soft)", color: "var(--muted)" }}>쌤이 이번 유닛 영상을 준비하고 있어요.</div>}
            {vids.map((v, i) => {
              const src = embedUrl(v.url);
              const watched = checks.has(v.key) || checks.has("class1");
              const last = i === vids.length - 1;
              return (
                <div key={v.key} className="col" style={{ gap: 8, ...(i ? { borderTop: "1px solid var(--line)", paddingTop: 12 } : {}) }}>
                  <div className="row" style={{ gap: 6 }}>
                    <span className={`chip ${v.kind === "글쓰기" ? "warn" : ""}`}>{vids.length > 1 ? `${i + 1}. ` : ""}{v.kind === "문법" ? "📘 문법" : "✍️ 글쓰기"}</span>
                    {v.title && <b className="small">{v.title}</b>}
                  </div>
                  {src ? (
                    <div className="vid"><iframe src={src} title={v.title || `${v.kind} 영상`} allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen /></div>
                  ) : (
                    <a href={v.url} target="_blank" rel="noreferrer" className="btn ghost sm">영상 열기</a>
                  )}
                  {v.note && <div className="small" style={{ lineHeight: 1.6 }}>{v.note}</div>}
                  <VideoDone unitId={unit.id} k={v.key} done={watched} doneText={last ? "다 봤어요 ✓ 이제 ④ 문장 연습을 해요" : `${v.kind} 영상 다 봤어요 ✓ 다음 영상을 봐요`} />
                </div>
              );
            })}
          </section>

          <section className="scard col">
            <div className="row" style={{ justifyContent: "space-between" }}><h2 className="sh2">④ 문장 연습</h2><span className="small muted">10문장씩</span></div>
            {Array.from({ length: sets }, (_, i) => i + 1).map((s) => (
              <div key={s} className="row" style={{ flexWrap: "nowrap" }}>
                <span className="small" style={{ width: 52, fontWeight: 800 }}>Set {s}</span>
                <div className="pbar" style={{ flex: 1 }}><span style={{ width: `${(setDone("s", s) / SENT_ACTS.length) * 100}%` }} /></div>
                <span className="small muted">{setDone("s", s)} / {SENT_ACTS.length}</span>
              </div>
            ))}
            <div className="small muted">듣고 쉐도잉 → 덩어리 배열</div>
            {st.get(4)?.status === "locked" ? (
              <div className="bubble no">영상 강의를 먼저 끝까지 봐요</div>
            ) : (
              <Link href="/student/sentences" className="btn sm">{st.get(4)?.status === "done" ? "다시 보기" : "문장 연습하러 가기"}</Link>
            )}
          </section>

          <section className="scard col">
            <div className="row" style={{ justifyContent: "space-between" }}><h2 className="sh2">숙제 안내</h2><span className="small muted">⑤ 숙제 · 내 글 쓰기</span></div>
            <div className="card warn" style={{ color: "var(--ink)", whiteSpace: "pre-wrap", lineHeight: 1.7, fontSize: 15 }}>
              {guide?.homework || "이번 유닛에서 한 과제(문장 연습 1 · 2, 문장 쓰기, 영작 연습, 서술형 확장 1 · 2 · 3)를 모두 사진으로 찍어 ⑤에 올려요.\n마감 날 밤 10시까지 올리면 쌤이 첨삭해 줘요."}
            </div>
            {unitMats.length > 0 && <Link href="/student/prep" className="small" style={{ fontWeight: 800 }}>이번 유닛 교재 {unitMats.length}개 다시 받기</Link>}
            {!p5 ? (
              <Link href="/student/proof/5" className="btn sm">⑤ 숙제 사진 올리기</Link>
            ) : p5.status === "submitted" ? (
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="bubble ok" style={{ flex: 1 }}>⑤ 올렸어요 ✓ 쌤이 첨삭하고 있어요</span>
                <Link href="/student/proof/5" className="btn ghost sm">사진 바꾸기</Link>
              </div>
            ) : (
              <div className="bubble ok">⑤ 숙제 완료 ✓ 쌤 첨삭이 왔어요. 아래에서 확인해요</div>
            )}
          </section>

          <section className="scard col span2">
            <div className="row" style={{ justifyContent: "space-between" }}><h2 className="sh2">과제 제출 · 쌤 첨삭</h2>{p5?.status === "returned" && !p5.seen && <span className="chip red">첨삭 도착</span>}</div>
            {!p5 ? (
              <div className="small muted">⑤ 숙제 사진을 올리면 쌤이 빨간 펜으로 첨삭해요. 첨삭이 오면 여기서 내 사진과 나란히 볼 수 있어요.</div>
            ) : p5.status === "submitted" ? (
              <div className="bubble" style={{ background: "var(--soft)", color: "var(--muted)" }}>올렸어요. 쌤이 첨삭하고 있어요.</div>
            ) : (
              <>
                <div className="grid2">
                  <div className="col" style={{ gap: 4 }}>
                    <span className="small muted" style={{ fontWeight: 800 }}>내가 올린 사진</span>
                    {p5Photo && <Link href={`/view/${p5.id}`} className="photo"><img src={p5Photo} alt="내가 올린 사진" /></Link>}
                  </div>
                  <div className="col" style={{ gap: 4 }}>
                    <span className="small" style={{ color: "var(--red)", fontWeight: 800 }}>쌤 첨삭본</span>
                    {p5Photo && (
                      <Link href={`/view/${p5.id}`} className="photo" style={{ border: "2px solid var(--red)" }}>
                        <img src={p5Photo} alt="쌤 첨삭본" />
                        {p5Markup && <img className="overlay" src={p5Markup} alt="" />}
                      </Link>
                    )}
                  </div>
                </div>
                {p5.comment && <div className="card tint small" style={{ whiteSpace: "pre-wrap", lineHeight: 1.6 }}><b>쌤 한마디</b> · {p5.comment}</div>}
                <div className="grid2">
                  <Link href={`/student/feedback/${p5.id}`} className="btn ghost sm">⑥ 첨삭 자세히 보기</Link>
                  <Link href="/student/proof/7" className="btn sm">⑦ '다시 쓰기' 종이 올리기</Link>
                </div>
              </>
            )}
          </section>
        </div>
    </StudentShell>
  );
}
