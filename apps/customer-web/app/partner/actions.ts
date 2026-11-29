"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fetchAuthenticatedApi } from "@/lib/api";

function value(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export async function createSupplierApplication(formData: FormData) {
  const result = await fetchAuthenticatedApi<{ id: string }>("/suppliers/applications", {
    method: "POST",
    body: JSON.stringify({ name: value(formData, "name") }),
  });
  revalidatePath("/partner");
  redirect(`/partner/${encodeURIComponent(result.id)}`);
}

export async function updateSupplierApplication(formData: FormData) {
  const supplierId = value(formData, "supplierId");
  await fetchAuthenticatedApi(`/suppliers/${encodeURIComponent(supplierId)}/application`, {
    method: "PATCH",
    body: JSON.stringify({
      name: value(formData, "name"),
      legalName: value(formData, "legalName"),
      contactEmail: value(formData, "contactEmail"),
      contactPhone: value(formData, "contactPhone"),
      registeredAddress: value(formData, "registeredAddress"),
    }),
  });
  revalidatePath(`/partner/${supplierId}`);
  redirect(`/partner/${supplierId}`);
}

export async function submitSupplierApplication(formData: FormData) {
  const supplierId = value(formData, "supplierId");
  await fetchAuthenticatedApi(`/suppliers/${encodeURIComponent(supplierId)}/application/submit`, {
    method: "POST",
  });
  revalidatePath(`/partner/${supplierId}`);
  redirect(`/partner/${supplierId}`);
}

export async function createBranch(formData: FormData) {
  const supplierId = value(formData, "supplierId");
  await fetchAuthenticatedApi(`/suppliers/${encodeURIComponent(supplierId)}/branches`, {
    method: "POST",
    body: JSON.stringify({
      name: value(formData, "name"),
      addressLine: value(formData, "addressLine"),
      barangay: value(formData, "barangay"),
      city: value(formData, "city"),
      province: value(formData, "province"),
      postalCode: value(formData, "postalCode"),
      phoneNumber: value(formData, "phoneNumber"),
    }),
  });
  revalidatePath(`/partner/${supplierId}`);
  redirect(`/partner/${supplierId}`);
}

export async function updateBranch(formData: FormData) {
  const supplierId = value(formData, "supplierId");
  const branchId = value(formData, "branchId");
  await fetchAuthenticatedApi(
    `/suppliers/${encodeURIComponent(supplierId)}/branches/${encodeURIComponent(branchId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        name: value(formData, "name"),
        addressLine: value(formData, "addressLine"),
        barangay: value(formData, "barangay"),
        city: value(formData, "city"),
        province: value(formData, "province"),
        postalCode: value(formData, "postalCode"),
        phoneNumber: value(formData, "phoneNumber"),
        status: value(formData, "status"),
      }),
    },
  );
  revalidatePath(`/partner/${supplierId}`);
  redirect(`/partner/${supplierId}`);
}

export async function createComplianceRecord(formData: FormData) {
  const supplierId = value(formData, "supplierId");
  await fetchAuthenticatedApi(`/suppliers/${encodeURIComponent(supplierId)}/compliance-records`, {
    method: "POST",
    body: JSON.stringify({
      category: value(formData, "category"),
      displayName: value(formData, "displayName"),
      referenceNumber: value(formData, "referenceNumber"),
      issuedAt: value(formData, "issuedAt") || undefined,
      expiresAt: value(formData, "expiresAt") || undefined,
    }),
  });
  revalidatePath(`/partner/${supplierId}`);
  redirect(`/partner/${supplierId}`);
}

export async function updateComplianceRecord(formData: FormData) {
  const supplierId = value(formData, "supplierId");
  const recordId = value(formData, "recordId");
  await fetchAuthenticatedApi(
    `/suppliers/${encodeURIComponent(supplierId)}/compliance-records/${encodeURIComponent(recordId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        category: value(formData, "category"),
        displayName: value(formData, "displayName"),
        referenceNumber: value(formData, "referenceNumber"),
        issuedAt: value(formData, "issuedAt") || undefined,
        expiresAt: value(formData, "expiresAt") || undefined,
      }),
    },
  );
  revalidatePath(`/partner/${supplierId}`);
  redirect(`/partner/${supplierId}`);
}

export async function setSupplierProduct(formData: FormData) {
  const supplierId = value(formData, "supplierId");
  const productId = value(formData, "productId");
  await fetchAuthenticatedApi(
    `/suppliers/${encodeURIComponent(supplierId)}/catalog/${encodeURIComponent(productId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ isActive: value(formData, "isActive") === "true" }),
    },
  );
  revalidatePath(`/partner/${supplierId}`);
  redirect(`/partner/${supplierId}`);
}
