"use client";
import { useFormState, useFormStatus } from "react-dom";
import { useState } from "react";
import { saveGuide } from "@/app/actions/content";
import { thumbUrl } from "@/lib/video";

/** 주소를 넣으면 바로 썸네일 미리보기 */
function Preview({ url }: { url: string }) {
  const t = thumbUrl(url.trim());
  if (!url.trim()) return null;
  return t ? <img src={t} alt="썸네일 미리보기" className="vprev" /> : <div className="small muted">이 주소는 썸네일 미리보기가 없어요 (Vimeo 등). 학생 화면에서는 영상 플레이어로 보여요.</div>;
}

type G = { video_url: string | null; video_title: string | null; video_note: string | null; video2_url?: string | null; video2_title?: string | null; video2_note?: string | null; homework: string | null; must_watch: boolean | null } | null;

function Submit() {
  const { pending } = useFormStatus();
  return <button className="btn" disabled={pending}>{pending ? "저장 중…" : "저장하기"}</button>;
}

/** 유닛 하나의 영상 강의 · 숙제 안내 */
export default function GuideForm({ unitId, g }: { unitId: string; g: G }) {
  const [state, action] = useFormState(saveGuide.bind(null, unitId), undefined);
  const [u1, setU1] = useState(g?.video_url ?? "");
  const [u2, setU2] = useState(g?.video2_url ?? "");
  return (
    <form action={action} className="col" key={unitId}>
      <fieldset className="vbox">
        <legend><span className="chip">📘 문법용 영상</span> <span className="small muted">학생에게 먼저 보여요</span></legend>
        <label className="field"><span>문법 영상 주소 (YouTube 일부 공개 · Vimeo 링크)</span><input name="video_url" className="input" style={{ fontSize: 15 }} value={u1} onChange={(e) => setU1(e.target.value)} placeholder="https://youtu.be/..." autoComplete="off" /></label>
        <Preview url={u1} />
        <label className="field"><span>문법 영상 제목</span><input name="video_title" className="input" style={{ fontSize: 15 }} defaultValue={g?.video_title ?? ""} placeholder="예) 누구에게 무엇을 주다" /></label>
        <label className="field"><span>학생에게 보일 한 줄 설명 (선택)</span><input name="video_note" className="input" style={{ fontSize: 15 }} defaultValue={g?.video_note ?? ""} placeholder="예) give · send · show · tell 순서 익히기" /></label>
      </fieldset>
      <fieldset className="vbox">
        <legend><span className="chip warn">✍️ 글쓰기용 영상</span> <span className="small muted">문법 영상 다음에 보여요 · Step 6부터는 이것만 넣어도 돼요</span></legend>
        <label className="field"><span>글쓰기 영상 주소</span><input name="video2_url" className="input" style={{ fontSize: 15 }} value={u2} onChange={(e) => setU2(e.target.value)} placeholder="https://youtu.be/..." autoComplete="off" /></label>
        <Preview url={u2} />
        <label className="field"><span>글쓰기 영상 제목</span><input name="video2_title" className="input" style={{ fontSize: 15 }} defaultValue={g?.video2_title ?? ""} placeholder="예) 내 글에 이유 두 개 넣기" /></label>
        <label className="field"><span>학생에게 보일 한 줄 설명 (선택)</span><input name="video2_note" className="input" style={{ fontSize: 15 }} defaultValue={g?.video2_note ?? ""} placeholder="예) First, ... Second, ... 로 이어 쓰기" /></label>
      </fieldset>
      <label className="row" style={{ gap: 8, fontSize: 15 }}><input type="checkbox" name="must_watch" defaultChecked={g?.must_watch !== false} style={{ width: 20, height: 20 }} />영상을 다 봐야 ④ 문장 연습이 열리게 하기</label>
      <label className="field"><span>⑤ 숙제 안내 (학생 홈 '숙제 안내' 칸에 보여요 · 비우면 기본 문구)</span><textarea name="homework" className="textarea" style={{ fontSize: 15 }} defaultValue={g?.homework ?? ""} placeholder={"예) 워크북 7~8쪽 영작 연습\n9~10쪽 내 글 쓰기 (5~7문장)\n다 쓰면 쪽마다 사진 올리기"} /></label>
      <Submit />
      {state?.msg && <div className={`bubble ${state.ok ? "ok" : "no"}`}>{state.msg}</div>}
      <div className="small muted">영상은 하나만 넣어도 돼요. 두 주소를 다 지우고 저장하면 이 유닛은 영상 없이 ③을 건너뛰어요.</div>
    </form>
  );
}
