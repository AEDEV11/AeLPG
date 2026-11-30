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

export async function setBranchOperatingHours(formData: FormData) {
  const supplierId = value(formData, "supplierId");
  const branchId = value(formData, "branchId");
  const hours = Array.from({ length: 7 }, (_, dayOfWeek) => {
    const isClosed = formData.get(`closed_${dayOfWeek}`) === "on";
    return {
      dayOfWeek,
      isClosed,
      ...(isClosed
        ? {}
        : {
            opensAt: value(formData, `opensAt_${dayOfWeek}`),
            closesAt: value(formData, `closesAt_${dayOfWeek}`),
          }),
    };
  });
  await fetchAuthenticatedApi(
    `/suppliers/${encodeURIComponent(supplierId)}/branches/${encodeURIComponent(branchId)}/hours`,
    { method: "PUT", body: JSON.stringify({ hours }) },
  );
  revalidatePath(`/partner/${supplierId}`);
  redirect(`/partner/${supplierId}#branches`);
}

export async function setBranchScheduleOverride(formData: FormData) {
  const supplierId = value(formData, "supplierId");
  const branchId = value(formData, "branchId");
  const isClosed = formData.get("isClosed") === "on";
  await fetchAuthenticatedApi(
    `/suppliers/${encodeURIComponent(supplierId)}/branches/${encodeURIComponent(branchId)}/schedule-overrides`,
    {
      method: "POST",
      body: JSON.stringify({
        date: value(formData, "date"),
        isClosed,
        ...(isClosed
          ? {}
          : { opensAt: value(formData, "opensAt"), closesAt: value(formData, "closesAt") }),
        reason: value(formData, "reason"),
      }),
    },
  );
  revalidatePath(`/partner/${supplierId}`);
  redirect(`/partner/${supplierId}#branches`);
}

export async function setBranchServiceArea(formData: FormData) {
  const supplierId = value(formData, "supplierId");
  const branchId = value(formData, "branchId");
  let geojson: unknown;
  try {
    geojson = JSON.parse(value(formData, "geojson"));
  } catch {
    throw new Error("Enter a valid GeoJSON geometry before saving the service area.");
  }
  if (!geojson || typeof geojson !== "object" || Array.isArray(geojson)) {
    throw new Error("Enter a GeoJSON Polygon or MultiPolygon geometry.");
  }
  await fetchAuthenticatedApi(
    `/suppliers/${encodeURIComponent(supplierId)}/branches/${encodeURIComponent(branchId)}/service-areas`,
    {
      method: "PUT",
      body: JSON.stringify({
        name: value(formData, "name"),
        geojson,
        isActive: formData.get("isActive") !== "off",
      }),
    },
  );
  revalidatePath(`/partner/${supplierId}`);
  redirect(`/partner/${supplierId}#branches`);
}

export async function setBranchProductListing(formData: FormData) {
  const supplierId = value(formData, "supplierId");
  const branchId = value(formData, "branchId");
  const productId = value(formData, "productId");
  await fetchAuthenticatedApi(
    `/suppliers/${encodeURIComponent(supplierId)}/branches/${encodeURIComponent(branchId)}/catalog/${encodeURIComponent(productId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        isActive: formData.get("isActive") === "on",
        unitPrice: Number(value(formData, "unitPrice")),
        exchangeRequired: formData.get("exchangeRequired") === "on",
        emptyCylinderDiscount: Number(value(formData, "emptyCylinderDiscount")),
        exchangeNotes: value(formData, "exchangeNotes") || undefined,
      }),
    },
  );
  revalidatePath(`/partner/${supplierId}`);
  redirect(`/partner/${supplierId}#branches`);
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

export async function uploadComplianceDocument(formData: FormData) {
  const supplierId = value(formData, "supplierId");
  const recordId = value(formData, "recordId");
  const selectedFile = formData.get("file");
  if (typeof selectedFile === "string" || !selectedFile || selectedFile.size === 0) {
    throw new Error("Choose a compliance document before uploading.");
  }
  const apiForm = new FormData();
  apiForm.append("file", selectedFile, selectedFile.name);
  await fetchAuthenticatedApi(
    `/suppliers/${encodeURIComponent(supplierId)}/compliance-records/${encodeURIComponent(recordId)}/documents`,
    { method: "POST", body: apiForm },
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
