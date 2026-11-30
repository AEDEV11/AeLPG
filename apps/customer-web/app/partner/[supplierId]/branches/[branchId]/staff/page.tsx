import Link from "next/link";
import { DashboardLayout } from "@aelpg/ui";
import { NotificationCenter } from "../../../../../notifications/notification-center";
import { StaffManagementPanel } from "../../../staff-management";

export const dynamic = "force-dynamic";

export default async function BranchStaffPage({
  params,
}: {
  params: Promise<{ supplierId: string; branchId: string }>;
}) {
  const { supplierId, branchId } = await params;
  return (
    <DashboardLayout
      title="Branch personnel"
      navigation={
        <ul className="dashboard-nav-list">
          <li>
            <Link href={`/partner/${encodeURIComponent(supplierId)}`}>Supplier workspace</Link>
          </li>
          <li>
            <a aria-current="page" href="#branch-staff">
              Branch personnel
            </a>
          </li>
        </ul>
      }
      actions={<NotificationCenter />}
      theme="partner"
    >
      <div className="operations-page" id="branch-staff">
        <StaffManagementPanel supplierId={supplierId} branchId={branchId} />
      </div>
    </DashboardLayout>
  );
}
