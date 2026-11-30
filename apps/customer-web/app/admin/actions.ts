"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fetchAuthenticatedApi } from "@/lib/api";

function value(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export async function reviewSupplierApplication(formData: FormData) {
  const supplierId = value(formData, "supplierId");
  await fetchAuthenticatedApi(`/admin/suppliers/${encodeURIComponent(supplierId)}/review`, {
    method: "POST",
    body: JSON.stringify({
      decision: value(formData, "decision"),
      reason: value(formData, "reason"),
    }),
  });
  revalidatePath("/admin/suppliers");
  revalidatePath(`/admin/suppliers/${supplierId}`);
  redirect("/admin/suppliers");
}

export async function reviewComplianceRecord(formData: FormData) {
  const supplierId = value(formData, "supplierId");
  const recordId = value(formData, "recordId");
  await fetchAuthenticatedApi(
    `/admin/suppliers/${encodeURIComponent(supplierId)}/compliance-records/${encodeURIComponent(recordId)}/review`,
    {
      method: "POST",
      body: JSON.stringify({
        decision: value(formData, "decision"),
        note: value(formData, "note"),
      }),
    },
  );
  revalidatePath(`/admin/suppliers/${supplierId}`);
  redirect(`/admin/suppliers/${supplierId}`);
}

export async function reviewComplianceDocument(formData: FormData) {
  const supplierId = value(formData, "supplierId");
  const recordId = value(formData, "recordId");
  const documentId = value(formData, "documentId");
  await fetchAuthenticatedApi(
    `/admin/suppliers/${encodeURIComponent(supplierId)}/compliance-records/${encodeURIComponent(recordId)}/documents/${encodeURIComponent(documentId)}/review`,
    {
      method: "POST",
      body: JSON.stringify({
        decision: value(formData, "decision"),
        note: value(formData, "note"),
      }),
    },
  );
  revalidatePath(`/admin/suppliers/${supplierId}`);
  redirect(`/admin/suppliers/${supplierId}`);
}

export async function createCatalogProduct(formData: FormData) {
  await fetchAuthenticatedApi("/admin/catalog/products", {
    method: "POST",
    body: JSON.stringify({
      sku: value(formData, "sku"),
      brand: value(formData, "brand"),
      displayName: value(formData, "displayName"),
      capacityKg: Number(value(formData, "capacityKg")),
    }),
  });
  revalidatePath("/admin/catalog");
  redirect("/admin/catalog");
}

export async function createComplianceRequirement(formData: FormData) {
  await fetchAuthenticatedApi("/admin/compliance-requirements", {
    method: "POST",
    body: JSON.stringify({
      code: value(formData, "code"),
      displayName: value(formData, "displayName"),
      description: value(formData, "description") || undefined,
      isRequired: formData.get("isRequired") === "on",
    }),
  });
  revalidatePath("/admin/compliance");
  redirect("/admin/compliance");
}

export async function updateComplianceRequirement(formData: FormData) {
  const requirementId = value(formData, "requirementId");
  await fetchAuthenticatedApi(
    `/admin/compliance-requirements/${encodeURIComponent(requirementId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        displayName: value(formData, "displayName"),
        description: value(formData, "description") || undefined,
        isRequired: formData.get("isRequired") === "on",
        isActive: formData.get("isActive") === "on",
      }),
    },
  );
  revalidatePath("/admin/compliance");
  redirect("/admin/compliance");
}
