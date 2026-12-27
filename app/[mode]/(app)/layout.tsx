import { Shell } from "@/components/shell";
import { countAlerts } from "@/lib/alerts";
import { countUnread } from "@/lib/chat";
import { pageMode, requireViewer } from "@/lib/session";

export default async function AppLayout({ children, params }: LayoutProps<"/[mode]">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode);
  const [alerts, unread] = await Promise.all([countAlerts(viewer), countUnread(viewer)]);
  return (
    <Shell mode={mode} name={viewer.name} role={viewer.role} look={viewer.child ? "child" : viewer.role} alerts={alerts} unread={unread}>
      {children}
    </Shell>
  );
}
