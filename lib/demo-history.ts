// A week of made-up history, so Progress and Alerts have something to show in a demo copy.
import { manilaDate } from "./age";
import { db, rows } from "./db";
import { snapshotOf, weekEnding } from "./progress";
import { dueOn, foodById, type Routine } from "./routine";

type Person = { patientId: string; routine: Routine; markers: { id: string; name: string }[] };

// [days ago, time] pairs left unmarked.
const SKIPPED = { rosa: ["5 15:30", "3 19:00", "1 19:00"], miko: ["4 15:00", "2 20:00", "1 15:00"] };

export async function seedHistory(clinicId: string, people: { rosa: Person; miko: Person }) {
  const past = weekEnding(manilaDate()).slice(0, -1);
  const logs: Record<string, unknown>[] = [];
  const reports: Record<string, unknown>[] = [];

  for (const key of ["rosa", "miko"] as const) {
    const { patientId, routine, markers } = people[key];
    past.forEach((date, i) => {
      const ago = past.length - i;
      dueOn(routine, date).forEach(({ item, time }, n) => {
        if (SKIPPED[key].includes(`${ago} ${time}`)) return;
        const marker = markers[(i + n) % markers.length];
        let shown = item;
        // One swap yesterday, still waiting for the care team to see it.
        if (key === "rosa" && ago === 1 && item.kind === "meal" && item.meal === "Dinner") {
          shown = { ...item, foods: item.foods.map((f) => (f.foodId === "chicken-breast" ? { ...f, foodId: "tilapia" } : f)) };
          reports.push({
            patient_id: patientId, clinic_id: clinicId, item_id: item.id, due_date: date, due_time: time,
            food_id: "chicken-breast", kind: "food", wanted: foodById("chicken-breast")!.name,
            swap: { foodId: "tilapia", name: foodById("tilapia")!.name },
            created_by: marker.id, created_by_name: marker.name, created_at: `${date}T${time}:00+08:00`,
          });
        }
        logs.push({
          patient_id: patientId, clinic_id: clinicId, item_id: item.id, due_date: date, due_time: time, status: "done",
          snapshot: snapshotOf(shown), marked_by: marker.id, marked_by_name: marker.name, marked_at: `${date}T${time}:00+08:00`,
        });
      });
    });
  }
  rows(await db().from("logs").insert(logs));
  rows(await db().from("reports").insert(reports));
}
