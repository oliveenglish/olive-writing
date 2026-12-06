/** 학생 진행 상황 (서버 전용) */
import { db, BUCKET } from "./supabase";
import { firstUnit, getUnit, setCount, type Unit } from "./content";
import { PREP_KEY, SENT_ACTS, WORD_ACTS, sentKey, wordKey, type StepState } from "./steps";

export type Proof = {
  id: string;
  student_id: string;
  unit_id: string;
  step: number;
  photo_path: string;
  status: "submitted" | "returned";
  decision: string | null;
  markup_path: string | null;
  comment: string | null;
  seen: boolean;
  created_at: string;
  returned_at: string | null;
};

export type Guide = {
  unit_id: string;
  video_url: string | null;
  video_title: string | null;
  video_note: string | null;
  video2_url?: string | null;
  video2_title?: string | null;
  video2_note?: string | null;
  homework: string | null;
  must_watch: boolean | null;
  updated_at: string | null;
};

export type Vid = { key: "video" | "video2"; kind: "문법" | "글쓰기"; url: string; title: string | null; note: string | null };
/** 이 유닛 영상: 문법 먼저, 글쓰기 다음 (올린 것만) */
export function videosOf(g: Guide | null): Vid[] {
  if (!g) return [];
  const out: Vid[] = [];
  if (g.video_url) out.push({ key: "video", kind: "문법", url: g.video_url, title: g.video_title, note: g.video_note });
  if (g.video2_url) out.push({ key: "video2", kind: "글쓰기", url: g.video2_url, title: g.video2_title ?? null, note: g.video2_note ?? null });
  return out;
}

/** 유닛 안내 (영상 강의 · 숙제 안내) — 쌤 '영상 강의' 메뉴에서 넣어요. 표가 아직 없으면 null */
export async function guideOf(unitId: string): Promise<Guide | null> {
  const { data, error } = await db().from("unit_guides").select("*").eq("unit_id", unitId).maybeSingle();
  if (error) return null;
  return (data as Guide) ?? null;
}

/** 학생이 지금 하는 유닛 (쌤이 안 정했으면 첫 유닛) */
export function unitOf(p: { current_unit: string | null }): Unit {
  return getUnit(p.current_unit) ?? firstUnit();
}

export async function checksOf(studentId: string, unitId: string): Promise<Map<string, { score: number | null; total: number | null }>> {
  const { data } = await db().from("app_checks").select("key,score,total").eq("student_id", studentId).eq("unit_id", unitId);
  return new Map((data ?? []).map((r) => [r.key as string, { score: r.score as number | null, total: r.total as number | null }]));
}

/** 단계별 가장 최근 인증 */
export async function latestProofs(studentId: string, unitId: string): Promise<Map<number, Proof>> {
  const { data } = await db().from("proofs").select("*").eq("student_id", studentId).eq("unit_id", unitId).order("created_at", { ascending: false });
  const m = new Map<number, Proof>();
  for (const p of (data as Proof[]) ?? []) if (!m.has(p.step)) m.set(p.step, p);
  return m;
}

/** 7단계 상태 */
export async function stepStates(studentId: string, unitId: string): Promise<StepState[]> {
  const [checks, proofs, guide] = await Promise.all([checksOf(studentId, unitId), latestProofs(studentId, unitId), guideOf(unitId)]);
  const sets = setCount(unitId);
  const count = (keys: string[]) => keys.filter((k) => checks.has(k)).length;
  const wordKeys = Array.from({ length: sets }, (_, i) => WORD_ACTS.map((a) => wordKey(i + 1, a.key))).flat();
  const sentKeys = Array.from({ length: sets }, (_, i) => SENT_ACTS.map((a) => sentKey(i + 1, a.key))).flat();
  const setsDone = (prefix: "w" | "s", acts: readonly { key: string }[]) =>
    Array.from({ length: sets }, (_, i) => acts.every((a) => checks.has(`${prefix}${i + 1}-${a.key}`))).filter(Boolean).length;

  const app = (n: number, keys: string[], prefix: "w" | "s", acts: readonly { key: string }[]): StepState => {
    const c = count(keys);
    if (c === keys.length) return { n, status: "done", note: `Set ${sets}개 모두 끝` };
    if (c > 0) return { n, status: "doing", note: `Set ${setsDone(prefix, acts)} / ${sets} 끝` };
    return { n, status: "todo", note: "" };
  };
  const proof = (n: number): StepState => {
    const p = proofs.get(n);
    if (!p) return { n, status: "todo", note: "" };
    if (p.status === "submitted") return { n, status: "wait", note: n === 5 ? "쌤이 첨삭 중" : "쌤 확인 중" };
    const fresh = !p.seen;
    if (p.decision === "redo") return { n, status: "again", note: "다시 써서 올려요", fresh };
    return { n, status: "done", note: n === 5 ? "첨삭 완료" : "쌤 확인 ✓", fresh };
  };

  // ③ 영상 강의: 다 봤어요 (예전 수업 참석 체크 class1도 인정) · 영상이 없으면 건너뛰어요
  // 영상 2개(문법 · 글쓰기)면 둘 다 봐야 끝
  const vids = videosOf(guide);
  const hasVideo = vids.length > 0;
  const seen = vids.filter((v) => checks.has(v.key));
  const step3: StepState = checks.has("class1")
    ? { n: 3, status: "done", note: "다 봤어요" }
    : !hasVideo
      ? { n: 3, status: "done", note: "이번 유닛은 영상이 없어요" }
      : seen.length === vids.length
        ? { n: 3, status: "done", note: "다 봤어요" }
        : seen.length
          ? { n: 3, status: "doing", note: vids.map((v) => `${v.kind} ${checks.has(v.key) ? "✓" : "남음"}`).join(" · ") }
          : { n: 3, status: "todo", note: vids.map((v) => `${v.kind} 영상`).join(" → ") };

  // ④ 문장 연습: 영상을 꼭 봐야 하는 유닛이면 영상 뒤에 열려요
  let step4 = app(4, sentKeys, "s", SENT_ACTS);
  if (hasVideo && guide?.must_watch !== false && step3.status !== "done" && step4.status === "todo")
    step4 = { n: 4, status: "locked", note: "영상 강의를 먼저 봐요" };

  // ⑥ 쌤 첨삭 확인: ⑤ 첨삭이 오면 열리고, 첨삭을 열어 보면 끝
  const p5 = proofs.get(5);
  let step6: StepState;
  if (!p5) step6 = { n: 6, status: "locked", note: "⑤ 숙제를 올리면 쌤이 첨삭해요" };
  else if (p5.status === "submitted") step6 = { n: 6, status: "locked", note: "쌤이 첨삭 중이에요" };
  else if (!p5.seen) step6 = { n: 6, status: "new", note: "첨삭 도착! 열어서 확인해요", fresh: true };
  else step6 = { n: 6, status: "done", note: "확인했어요" };

  // ⑦ 다시 쓰기: 첨삭을 확인한 뒤에 열려요
  let step7 = proof(7);
  if (step7.status === "todo" && step6.status !== "done") step7 = { n: 7, status: "locked", note: "첨삭을 확인하면 열려요" };

  // 순서: ① 교재 준비(n 0) · ② 단어(n 1) · ③ 영상 · ④ 문장 · ⑤ 숙제 · ⑥ 첨삭 확인 · ⑦ 다시 쓰기 (예전 ② 단어 쓰기 인증은 뺐어요)
  return [prepState(checks), app(1, wordKeys, "w", WORD_ACTS), step3, step4, proof(5), step6, step7];
}

/** 시작 전 '교재 준비' (7단계와 따로 · 번호 없이 맨 위) */
export function prepState(checks: Map<string, unknown>): StepState {
  return checks.has(PREP_KEY) ? { n: 0, status: "done", note: "준비 완료" } : { n: 0, status: "todo", note: "" };
}

/**
 * 쌤 공지 (학생 홈 맨 위) · 따로 표를 만들지 않고 unit_guides 줄에 넣어요
 *   전체 학생: 'notice:쌤ID' · 학생 한 명: 'notice:s:학생ID'
 */
export const noticeId = (teacherId: string) => `notice:${teacherId}`;
export const studentNoticeId = (studentId: string) => `notice:s:${studentId}`;
export type Notice = { text: string; at: string | null; mine: boolean };
export async function noticeFor(student: { id: string; class_id: string | null }): Promise<Notice[]> {
  const ids = [studentNoticeId(student.id)];
  if (student.class_id) {
    const { data: c } = await db().from("classes").select("teacher_id").eq("id", student.class_id).maybeSingle();
    if (c) ids.push(noticeId(c.teacher_id as string));
  }
  const { data, error } = await db().from("unit_guides").select("unit_id,homework,updated_at").in("unit_id", ids);
  if (error) return [];
  return ((data as { unit_id: string; homework: string | null; updated_at: string | null }[]) ?? [])
    .filter((r) => r.homework)
    .map((r) => ({ text: r.homework!, at: r.updated_at, mine: r.unit_id.startsWith("notice:s:") }))
    .sort((x, y) => Number(y.mine) - Number(x.mine));
}

/** 쌤이 확인 · 첨삭했는데 학생이 아직 안 본 것 (지난 유닛 것도 포함) */
export async function unseenFeedback(studentId: string): Promise<Proof[]> {
  const { data } = await db().from("proofs").select("*").eq("student_id", studentId).eq("status", "returned").eq("seen", false).order("returned_at", { ascending: false });
  return (data as Proof[]) ?? [];
}

/** 알림 문구 */
export function feedbackText(p: Proof): { title: string; tone: "ok" | "redo" | "red" } {
  if (p.decision === "redo") return p.markup_path ? { title: "빨간 펜 첨삭 · 다시 써 와요", tone: "red" } : { title: "다시 써 와요", tone: "redo" };
  if (p.decision === "corrected") return { title: "빨간 펜 첨삭이 왔어요", tone: "red" };
  return { title: p.step === 7 ? "잘했어요! 다음 유닛이 열렸어요" : "잘했어요! 쌤이 확인했어요", tone: "ok" };
}

export async function signedUrl(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  const { data } = await db().storage.from(BUCKET).createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}
