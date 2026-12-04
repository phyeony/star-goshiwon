// The business 직인 (official seal) image. It must never be public: the repo
// is public, so the image lives only in the private PASSPORTS R2 bucket
// (no public domain, no /media route) under STAMP_KEY. Admins upload it on
// 문서 양식 and every read goes through an admin-only route.

import { getPassportBucket } from "@/lib/passport/storage";

const STAMP_KEY = "issuer/stamp.png";

export const STAMP_MAX_BYTES = 2 * 1024 * 1024;

/** PNG with a transparent background, or null when none is uploaded yet. */
export async function getStamp(): Promise<Uint8Array | null> {
  const bucket = await getPassportBucket();
  const object = await bucket.get(STAMP_KEY);
  return object ? new Uint8Array(await object.arrayBuffer()) : null;
}

export async function putStamp(png: ArrayBuffer): Promise<void> {
  const bucket = await getPassportBucket();
  await bucket.put(STAMP_KEY, png, { httpMetadata: { contentType: "image/png" } });
}

export async function deleteStamp(): Promise<void> {
  const bucket = await getPassportBucket();
  await bucket.delete(STAMP_KEY);
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function isPng(bytes: Uint8Array): boolean {
  return PNG_SIGNATURE.every((b, i) => bytes[i] === b);
}
