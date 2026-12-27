// Default profile pictures: one little character per role. No photos of people are stored.
import Image, { type StaticImageData } from "next/image";
import doctor from "@/assets/doctor.webp";
import nurse from "@/assets/nurse.webp";
import patient from "@/assets/patient.webp";
import child from "@/assets/child.webp";
import dietitian from "@/assets/dietitian.webp";
import kitchen from "@/assets/kitchen.webp";
import man from "@/assets/man.webp";
import caregiver from "@/assets/caregiver.webp";
import type { Face } from "@/lib/faces";
import type { Role } from "@/lib/types";

export type Look = Role | "child";

const ART: Record<Face, StaticImageData> = { man, doctor, nurse, patient, child, dietitian, kitchen, caregiver };

export function Character({ look, size = 48 }: { look: Face; size?: number }) {
  return <Image src={ART[look]} alt="" width={size} height={size} unoptimized loading="eager" className="shrink-0 rounded-full" />;
}
