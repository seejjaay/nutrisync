"use client";

import { useEffect, useRef, useState } from "react";
import { hasNew } from "@/lib/chime";

// Kept outside the component so the choice lasts while the app stays open.
let audio: AudioContext | null = null;
let wanted = false;

function ring() {
  if (!audio) return;
  for (const [delay, pitch] of [[0, 880], [0.18, 1175]]) {
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    const at = audio.currentTime + delay;
    tone.frequency.value = pitch;
    volume.gain.setValueAtTime(0.15, at);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.35);
    tone.connect(volume).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 0.36);
  }
}

/** Sounds when a notice appears that wasn't on the screen before. Browsers only allow sound after a click. */
export function Chime({ notices }: { notices: string[] }) {
  const [on, setOn] = useState(wanted);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (wanted && hasNew(seen.current, notices)) ring();
    seen.current = new Set(notices);
  }, [notices]);

  const toggle = () => {
    wanted = !on;
    setOn(wanted);
    if (!wanted) return;
    audio ??= new AudioContext();
    void audio.resume().then(ring);
  };

  return (
    <button type="button" className="btn btn-small" aria-pressed={on} onClick={toggle}>
      {on ? "🔔 Sound on" : "🔕 Sound off"}
    </button>
  );
}
