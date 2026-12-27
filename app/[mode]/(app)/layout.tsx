import { Shell } from "@/components/shell";
import { countAlerts } from "@/lib/alerts";
import { countUnread } from "@/lib/chat";
import { referralCounts } from "@/lib/referrals";
import { pageMode, requireViewer } from "@/lib/session";

export default async function AppLayout({ children, params }: LayoutProps<"/[mode]">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode);
  const [alerts, unread, referrals] = await Promise.all([countAlerts(viewer), countUnread(viewer), referralCounts(viewer)]);
  const badges = { "/alerts": alerts + referrals.notes, "/messages": unread, "/patients": referrals.toDo, "/routine": referrals.toPick };
  return (
    <Shell mode={mode} name={viewer.name} role={viewer.role} look={viewer.child ? "child" : viewer.role} badges={badges} station={viewer.role === "nurse" && !!viewer.wardId}>
      {children}
    </Shell>
  );
}
