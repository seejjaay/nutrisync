import { notFound } from "next/navigation";
import { DemoBar } from "@/components/demo-bar";
import { demoEnabled } from "@/lib/mode";
import { getViewer, pageMode } from "@/lib/session";

export default async function ModeLayout({ children, params }: LayoutProps<"/[mode]">) {
  const mode = await pageMode(params);
  if (mode === "real") return children;
  if (!demoEnabled()) notFound();
  return (
    <>
      <DemoBar signedIn={!!(await getViewer("demo"))} />
      {children}
    </>
  );
}
