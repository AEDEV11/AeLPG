import { proxyAuthenticatedApiContent } from "@/lib/api";

type RouteContext = {
  params: Promise<{ supplierId: string; recordId: string; documentId: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  const { supplierId, recordId, documentId } = await params;
  return proxyAuthenticatedApiContent(
    `/admin/suppliers/${encodeURIComponent(supplierId)}/compliance-records/${encodeURIComponent(recordId)}/documents/${encodeURIComponent(documentId)}/content`,
  );
}
