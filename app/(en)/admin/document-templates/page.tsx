import { getDocumentTemplates } from "@/lib/documents/queries";
import { BLANK_RESIDENCE_FORMS } from "@/lib/documents/residence-form-assets.generated";
import { StampUploadCard } from "@/components/admin/stamp-upload-card";
import { DocumentTemplateManager } from "@/components/admin/document-template-manager";

export const dynamic = "force-dynamic";

const RESIDENCE_FORMS = [
  { lang: "en", label: "영문병기" },
  { lang: "zh", label: "중문병기" },
] as const;

export default async function DocumentTemplatesPage() {
  const templates = await getDocumentTemplates();

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">
          문서 양식
        </h1>
        <p className="text-sm text-gray-600 mt-2 max-w-3xl">
          체류 확인서와 이용 계약서의 양식을 관리합니다. 양식을 등록하지 않으면
          기본 양식으로 발급되며, 등록한 양식을 삭제하면 언제든 기본 양식으로
          되돌아갑니다. 게스트 정보는 발급할 때 입력하며 저장되지 않습니다.
        </p>
      </div>

      <StampUploadCard />

      <div className="mb-8 max-w-3xl rounded-xl border border-gray-200 bg-white px-4 py-3">
        <p className="text-sm font-medium text-gray-900">
          거주/숙소제공 확인서 (하이코리아 공식 양식)
        </p>
        <p className="text-sm text-gray-600 mt-1">
          하이코리아에서 받은 원본 양식에 우리 정보(주소, 대표자, 연락처,
          관계·주거형태, 업체명, 직인)를 채워 둔 PDF입니다. 인쇄한 뒤 손님
          정보, 호실, 날짜, 대표자 주민등록번호, 소유형태를 손으로 채우세요.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {RESIDENCE_FORMS.map((form) =>
            BLANK_RESIDENCE_FORMS[form.lang] ? (
              <a
                key={form.lang}
                href={`/api/admin/documents/residence-form?lang=${form.lang}`}
                className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700"
              >
                {form.label} PDF 받기
              </a>
            ) : (
              <span
                key={form.lang}
                className="px-4 py-2 rounded-lg text-sm font-medium text-gray-400 border border-gray-200"
              >
                {form.label} (원본 양식 준비 중)
              </span>
            )
          )}
        </div>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 mb-8 max-w-3xl">
        계약서 양식을 직접 올리는 경우, 단기 숙박을 주택임대차계약으로 표기하지
        않도록 주의하세요. &lsquo;본 계약은 주택임대차보호법상의 임대차계약이
        아닙니다&rsquo;에 해당하는 조항을 포함하는 것을 권장합니다. 저장 시
        자동으로 확인하여 안내합니다.
      </div>

      <DocumentTemplateManager templates={templates} />
    </div>
  );
}
