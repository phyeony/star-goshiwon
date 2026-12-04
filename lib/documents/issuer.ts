import { siteConfig } from "../site-data";

export interface Issuer {
  businessNameKo: string;
  businessNameEn: string;
  /** 사업자등록번호 */
  registrationNumber: string;
  representativeKo: string;
  representativeEn: string;
  addressKo: string;
  addressEn: string;
  phone: string;
  email: string;
  /** URL of the 직인 image (admin-only route). null = no stamp image. */
  stampImagePath: string | null;
}

// Registered business details as printed on the 사업자등록증. Issued
// documents are checked against it, so keep these identical to it.
// Everything here is public-facing document content; nothing is secret.
export const ISSUER: Issuer = {
  // Must match the 사업자등록증 exactly: 출입국 checks this letter against it.
  // The brand stays 스타고시원 on the site; the registered name is 스타고시텔.
  businessNameKo: "스타고시텔",
  businessNameEn: siteConfig.name,
  registrationNumber: "495-17-00545",
  representativeKo: "박계철",
  representativeEn: "Park Gye-cheol",
  addressKo: "서울특별시 동작구 만양로12가길 64", // TODO(owner): confirm Korean address
  addressEn: siteConfig.address,
  // siteConfig.phone is still a placeholder; this is the goshiwon landline.
  phone: "02-822-4336",
  email: siteConfig.email,
  // Admin-only route: the 직인 lives in private storage, never in this repo.
  stampImagePath: "/api/admin/documents/stamp",
};
