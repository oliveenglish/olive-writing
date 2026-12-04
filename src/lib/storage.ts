/** 저장 공간 사용량 (쌤 화면 전용 · 서버 전용) */
import { db, BUCKET } from "./supabase";
import { MAT_BUCKET } from "./materials";

/** Supabase 무료 요금제 파일 저장 공간 1GB · 요금제를 바꾸면 Vercel 환경 변수 STORAGE_LIMIT_MB로 바꿔요 */
export const STORAGE_LIMIT_MB = Number(process.env.STORAGE_LIMIT_MB) || 1024;

/** 폴더를 따라 내려가며 파일 크기를 더해요 (폴더는 metadata가 없어요) */
async function folderBytes(bucket: string, prefix = "", depth = 0): Promise<number> {
  let total = 0;
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db().storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error || !data?.length) break;
    for (const it of data) {
      const size = (it.metadata as { size?: number } | null)?.size;
      if (typeof size === "number") total += size;
      else if (depth < 3) total += await folderBytes(bucket, prefix ? `${prefix}/${it.name}` : it.name, depth + 1);
    }
    if (data.length < 1000) break;
  }
  return total;
}

export async function storageUsage(): Promise<{ photos: number; materials: number; used: number; limit: number } | null> {
  try {
    const [photos, materials] = await Promise.all([folderBytes(BUCKET), folderBytes(MAT_BUCKET)]);
    return { photos, materials, used: photos + materials, limit: STORAGE_LIMIT_MB * 1024 * 1024 };
  } catch {
    return null;
  }
}

export const mb = (n: number) => (n >= 1024 * 1024 * 1024 ? `${(n / 1024 / 1024 / 1024).toFixed(1)}GB` : `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)}MB`);
