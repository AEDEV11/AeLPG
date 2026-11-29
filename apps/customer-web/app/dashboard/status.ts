export function statusTone(
  status: string,
): "success" | "warning" | "danger" | "pending" | "neutral" {
  if (["ACTIVE", "APPROVED", "VERIFIED"].includes(status)) return "success";
  if (["SUSPENDED", "REJECTED"].includes(status)) return "danger";
  if (["NEEDS_CHANGES"].includes(status)) return "warning";
  if (["PENDING", "PENDING_VERIFICATION", "DRAFT", "SUBMITTED"].includes(status)) {
    return "pending";
  }
  return "neutral";
}
