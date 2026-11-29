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
