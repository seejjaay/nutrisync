import { Shell } from "@/components/shell";
import { countAlerts } from "@/lib/alerts";
import { pageMode, requireViewer } from "@/lib/session";

export default async function AppLayout({ children, params }: LayoutProps<"/[mode]">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode);
  return <Shell mode={mode} name={viewer.name} role={viewer.role} look={viewer.child ? "child" : viewer.role} alerts={await countAlerts(viewer)}>{children}</Shell>;
}
