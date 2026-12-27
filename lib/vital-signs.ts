// What can be measured, and the range outside which a number is surely a typing slip. Not clinical limits.
export const VITALS = {
  temp: { label: "Temperature", unit: "°C", min: 30, max: 45 },
  pulse: { label: "Pulse", unit: "beats/min", min: 20, max: 300 },
  resp: { label: "Breathing rate", unit: "breaths/min", min: 4, max: 80 },
  sys: { label: "Blood pressure, upper", unit: "mmHg", min: 40, max: 300 },
  dia: { label: "Blood pressure, lower", unit: "mmHg", min: 20, max: 200 },
  spo2: { label: "Oxygen saturation", unit: "%", min: 40, max: 100 },
  glucose: { label: "Blood sugar", unit: "mg/dL", min: 10, max: 1000 },
  weight: { label: "Weight", unit: "kg", min: 1, max: 400 },
} as const;
export type VitalKey = keyof typeof VITALS;

export const EVERY: [number, string][] = [[15, "Every 15 minutes"], [30, "Every 30 minutes"], [60, "Hourly"], [120, "Every 2 hours"], [240, "Every 4 hours"], [480, "Every 8 hours"], [720, "Every 12 hours"], [1440, "Once a day"]];
