import type { Metadata } from "next";
import { addStaff, addWard, createLink, setNurseWard } from "@/app/actions";
import { ActionForm, LinkButton } from "@/components/forms";
import { Avatar, PageHead } from "@/components/ui";
import { listWards } from "@/lib/admissions";
import { listStaff } from "@/lib/people";
import { ROLE_LABEL } from "@/lib/rules";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage({ params }: PageProps<"/[mode]/team">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, ["doctor"]);
  const [staff, wards] = await Promise.all([listStaff(viewer), listWards(viewer)]);

  return (
    <>
      <PageHead title="Team" sub="Doctors, nurses, dietitians, kitchen staff and wards" />
      <section className="card mb-5" aria-labelledby="wards-title">
        <h2 id="wards-title" className="mb-3">Wards</h2>
        <ul className="mb-4 flex flex-wrap gap-2">
          {wards.map((w) => <li key={w.id} className="chip">{w.name}</li>)}
          {!wards.length && <li className="text-muted">No wards yet.</li>}
        </ul>
        <details>
          <summary className="btn btn-small">＋ Add a ward</summary>
          <div className="max-w-md pt-4">
            <ActionForm action={addWard.bind(null, mode)} submit="Save ward">
              <label><span className="label">Ward name</span><input className="field" name="name" required maxLength={60} autoComplete="off" /></label>
            </ActionForm>
          </div>
        </details>
      </section>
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
              {s.role === "nurse" && !!wards.length && (
                <details>
                  <summary className="btn btn-small">Station: {wards.find((w) => w.id === s.wardId)?.name ?? "none"}</summary>
                  <div className="pt-3">
                    <ActionForm action={setNurseWard.bind(null, mode, s.id)} submit="Save station">
                      <label><span className="label">Ward</span>
                        <select className="field" name="ward" defaultValue={s.wardId ?? ""}>
                          <option value="">No ward station</option>
                          {wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                        </select>
                      </label>
                    </ActionForm>
                  </div>
                </details>
              )}
              {s.id !== viewer.accountId && (
                <LinkButton action={createLink.bind(null, mode, s.id)} name={s.name} label={s.hasPassword ? "Reset password link" : "Sign-in link"} />
              )}
            </li>
          ))}
        </ul>

        <details className="card">
          <summary className="btn btn-primary w-full">＋ Add staff</summary>
          <div className="pt-5">
            <ActionForm action={addStaff.bind(null, mode)} submit="Save">
              <label><span className="label">Full name</span><input className="field" name="name" autoComplete="off" required maxLength={120} /></label>
              <label>
                <span className="label">Role</span>
                <select className="field" name="role" defaultValue="nurse">
                  <option value="nurse">Nurse</option>
                  <option value="doctor">Doctor</option>
                  <option value="dietitian">Dietitian</option>
                  <option value="kitchen">Kitchen</option>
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
