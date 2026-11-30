import type { Metadata } from "next";
import { InvitationClient } from "./invitation-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Supplier invitation | AeLPG",
  robots: { index: false, follow: false },
};

export default function InvitationPage() {
  return <InvitationClient />;
}
