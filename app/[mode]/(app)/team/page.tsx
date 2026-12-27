import type { Metadata } from "next";
import { addStaff, createLink } from "@/app/actions";
import { ActionForm, LinkButton } from "@/components/forms";
import { Avatar, PageHead } from "@/components/ui";
import { listStaff } from "@/lib/people";
import { ROLE_LABEL } from "@/lib/rules";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage({ params }: PageProps<"/[mode]/team">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, ["doctor"]);
  const staff = await listStaff(viewer);

  return (
    <>
      <PageHead title="Team" sub="Doctors and nurses in your clinic" />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <ul className="grid gap-3">
          {staff.map((s) => (
            <li key={s.id} className="card grid gap-3">
              <span className="flex items-center gap-4 leading-tight">
                <Avatar look={s.role} size={56} />
                <span className="min-w-0">
                  <span className="block font-extrabold">{s.name}{s.id === viewer.accountId && " (you)"}</span>
                  <span className="block text-small text-muted">{ROLE_LABEL[s.role]}{s.email && ` · ${s.email}`}</span>
                </span>
              </span>
              {s.id !== viewer.accountId && (
                <LinkButton action={createLink.bind(null, mode, s.id)} name={s.name} label={s.hasPassword ? "Reset password link" : "Sign-in link"} />
              )}
            </li>
          ))}
        </ul>

        <details className="card">
          <summary className="btn btn-primary w-full">＋ Add a doctor or nurse</summary>
          <div className="pt-5">
            <ActionForm action={addStaff.bind(null, mode)} submit="Save">
              <label><span className="label">Full name</span><input className="field" name="name" autoComplete="off" required maxLength={120} /></label>
              <label>
                <span className="label">Role</span>
                <select className="field" name="role" defaultValue="nurse">
                  <option value="nurse">Nurse</option>
                  <option value="doctor">Doctor</option>
                </select>
              </label>
              <label><span className="label">Email</span><input className="field" type="email" name="email" autoComplete="off" required={mode === "real"} /></label>
            </ActionForm>
          </div>
        </details>
      </div>
    </>
  );
}
