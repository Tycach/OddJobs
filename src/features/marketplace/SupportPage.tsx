import { PageHeader } from "../../shared/components/WorkspaceUi"
import { UserSupportInbox } from "./SupportInbox"

export default function SupportPage({ role }: { role: "consumer" | "provider" }) {
  return <div className="content narrow">
    <PageHeader title="Help & Support" description="Open and track a private support case about one of your jobs." />
    <UserSupportInbox role={role} />
  </div>
}
