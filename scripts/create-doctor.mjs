// Makes a real clinic with its first doctor, and prints the link where that doctor sets a password.
// node --env-file=.env.local scripts/create-doctor.mjs "Dr. Name" name@example.com "Clinic name" [https://your-site]
import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const [name, email, clinic, site = "http://localhost:3000"] = process.argv.slice(2);
if (!name?.trim() || !email?.includes("@") || !clinic?.trim()) {
  console.error('Usage: node --env-file=.env.local scripts/create-doctor.mjs "Dr. Name" name@example.com "Clinic name" [https://your-site]');
  process.exit(1);
}

const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const must = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};

const made = must(await db.from("clinics").insert({ kind: "real", name: clinic.trim() }).select("id").single());
const account = await db.from("accounts")
  .insert({ clinic_id: made.id, kind: "real", role: "doctor", name: name.trim(), email: email.trim().toLowerCase() })
  .select("id").single();
if (account.error) {
  await db.from("clinics").delete().eq("id", made.id);
  console.error(account.error.code === "23505" ? "That email already has an account." : account.error.message);
  process.exit(1);
}

const token = randomBytes(32).toString("base64url");
must(await db.from("invites").insert({
  token_hash: createHash("sha256").update(token).digest("hex"),
  account_id: account.data.id,
  expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
}));

console.log(`Clinic id: ${made.id}`);
console.log(`Open this once, within 7 days, to set the password:\n${site.replace(/\/$/, "")}/invite/${token}`);
