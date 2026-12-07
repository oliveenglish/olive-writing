"use server";
import { revalidatePath } from "next/cache";
import { requireTeacher } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { getUnit } from "@/lib/content";
import { cleanUrl } from "@/lib/zoom";
import { COMMON, MAT_BUCKET } from "@/lib/materials";
import { noticeId, studentNoticeId } from "@/lib/progress";
import { myStudents } from "@/lib/teacher";

/* ───── 영상 강의 · 숙제 안내 (유닛마다 하나) ───── */
export async function saveGuide(unitId: string, _: { msg?: string; ok?: boolean } | undefined, fd: FormData): Promise<{ msg: string; ok: boolean }> {
  const me = await requireTeacher();
  if (!getUnit(unitId)) return { ok: false, msg: "유닛을 찾을 수 없어요." };
  const url = cleanUrl(fd.get("video_url"));
  const url2 = cleanUrl(fd.get("video2_url"));
  if (url === false) return { ok: false, msg: "문법 영상 주소는 https:// 로 시작하는 주소를 붙여 넣어 주세요." };
  if (url2 === false) return { ok: false, msg: "글쓰기 영상 주소는 https:// 로 시작하는 주소를 붙여 넣어 주세요." };
  const row = {
    unit_id: unitId,
    teacher_id: me.id,
    video_url: url,
    video_title: String(fd.get("video_title") || "").trim() || null,
    video_note: String(fd.get("video_note") || "").trim() || null,
    video2_url: url2,
    video2_title: String(fd.get("video2_title") || "").trim() || null,
    video2_note: String(fd.get("video2_note") || "").trim() || null,
    homework: String(fd.get("homework") || "").trim() || null,
    must_watch: fd.get("must_watch") === "on",
    updated_at: new Date().toISOString(),
  };
  const { error } = await db().from("unit_guides").upsert(row, { onConflict: "unit_id" });
  if (error) return { ok: false, msg: "저장하지 못했어요: " + error.message + (error.message.includes("video2") ? " → Supabase SQL Editor에서 글쓰기 영상 칸 추가 SQL을 먼저 실행해 주세요." : " (Supabase에서 schema.sql을 다시 실행했는지 확인)") };
  revalidatePath("/teacher/videos");
  revalidatePath("/student");
  return { ok: true, msg: `${unitId} 저장했어요. 학생 홈 ③ 영상 강의 · 숙제 안내에 바로 보여요.` };
}

/* ───── 학생 공지 (학생 홈 맨 위 · 비우고 저장하면 내려가요) ───── */
export async function saveNotice(_: { msg?: string; ok?: boolean } | undefined, fd: FormData): Promise<{ msg: string; ok: boolean }> {
  const me = await requireTeacher();
  const text = String(fd.get("notice") || "").trim().slice(0, 1000) || null;
  const to = String(fd.get("to") || "all");
  let id = noticeId(me.id);
  let who = "모든 학생";
  if (to !== "all") {
    const { students } = await myStudents(me.id);
    const st = students.find((x) => x.id === to);
    if (!st) return { ok: false, msg: "학생을 찾을 수 없어요." };
    id = studentNoticeId(st.id);
    who = `${st.name} 학생`;
  }
  const { error } = await db()
    .from("unit_guides")
    .upsert({ unit_id: id, teacher_id: me.id, homework: text, updated_at: new Date().toISOString() }, { onConflict: "unit_id" });
  if (error) return { ok: false, msg: "저장하지 못했어요: " + error.message };
  revalidatePath("/teacher");
  revalidatePath("/student");
  return { ok: true, msg: text ? `${who}에게 공지를 올렸어요. 학생 홈 맨 위에 보여요.` : `${who} 공지를 내렸어요.` };
}

/* ───── 교재 폴더 ───── */
const okFolder = (f: string) => f === COMMON || !!getUnit(f);

/** 파일을 브라우저에서 바로 Supabase로 올릴 수 있는 1회용 주소 (Vercel 용량 제한을 피해요) */
export async function materialUploadUrl(folder: string, fileName: string): Promise<{ path: string; token: string } | { error: string }> {
  const me = await requireTeacher();
  if (!okFolder(folder)) return { error: "폴더를 골라 주세요." };
  const ext = (fileName.split(".").pop() || "pdf").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "pdf";
  const safe = folder.replace(/[^A-Za-z0-9-]/g, "_");
  const path = `${me.id}/${safe}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { data, error } = await db().storage.from(MAT_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { error: "올릴 준비를 못 했어요: " + (error?.message ?? "") + " (schema.sql을 다시 실행했는지 확인)" };
  return { path: data.path, token: data.token };
}

export async function saveMaterial(input: { path: string; title: string; size: number; folder: string; visible: string; studentIds: string[]; isNew: boolean }): Promise<{ error?: string }> {
  const me = await requireTeacher();
  if (!okFolder(input.folder)) return { error: "폴더를 골라 주세요." };
  if (!input.path.startsWith(`${me.id}/`)) return { error: "파일 경로가 맞지 않아요." };
  const visible = ["all", "teacher", "some"].includes(input.visible) ? input.visible : "all";
  const { error } = await db().from("materials").insert({
    teacher_id: me.id,
    folder: input.folder,
    title: input.title.slice(0, 200) || "자료",
    file_path: input.path,
    size: input.size,
    visible,
    student_ids: visible === "some" ? input.studentIds : [],
    is_new: input.isNew,
  });
  if (error) {
    await db().storage.from(MAT_BUCKET).remove([input.path]);
    return { error: "저장하지 못했어요: " + error.message };
  }
  revalidatePath("/teacher/materials");
  revalidatePath("/student/materials");
  revalidatePath("/student");
  return {};
}

export async function deleteMaterial(id: string) {
  const me = await requireTeacher();
  const { data } = await db().from("materials").select("file_path").eq("id", id).eq("teacher_id", me.id).maybeSingle();
  if (!data) return;
  await db().storage.from(MAT_BUCKET).remove([data.file_path]);
  await db().from("materials").delete().eq("id", id).eq("teacher_id", me.id);
  revalidatePath("/teacher/materials");
  revalidatePath("/student/materials");
}

/** 교재를 다른 폴더로 옮기기 (파일은 그대로, 폴더 이름만 바꿔요) */
export async function moveMaterial(id: string, folder: string) {
  const me = await requireTeacher();
  if (!okFolder(folder)) return;
  const { data: cur } = await db().from("materials").select("visible").eq("id", id).eq("teacher_id", me.id).maybeSingle();
  if (!cur) return;
  const patch: { folder: string; visible?: string } = { folder };
  if (folder === COMMON) patch.visible = "teacher";
  else if (cur.visible === "teacher") patch.visible = "all"; // 공통 자료 → 유닛으로 옮기면 학생에게 보여요
  await db().from("materials").update(patch).eq("id", id).eq("teacher_id", me.id);
  revalidatePath("/teacher/materials");
  revalidatePath("/student/materials");
  revalidatePath("/student/prep");
  revalidatePath("/student");
}

export async function toggleNewMaterial(id: string, on: boolean) {
  const me = await requireTeacher();
  await db().from("materials").update({ is_new: on }).eq("id", id).eq("teacher_id", me.id);
  revalidatePath("/teacher/materials");
  revalidatePath("/student/materials");
}
