import { redirect } from "next/navigation";

/** 예전 '교재 폴더' 주소 → 이번 유닛 '교재 준비'로 */
export default function MaterialsPage() {
  redirect("/student/prep");
}
