import { CheckCircle2, Circle, Dot } from "lucide-react";
import { flow } from "@/data/careers";

/** Ward leader application progress (the steps in data/careers.ts → flow.tracker). */
export function Tracker({ stage }: { stage: number }) {
  return (
    <ol className="ap-tracker" aria-label="Your application progress">
      {flow.tracker.map((s, i) => (
        <li key={s} className={i < stage ? "is-done" : i === stage ? "is-now" : ""} aria-current={i === stage ? "step" : undefined}>
          {i < stage ? <CheckCircle2 size={18} aria-hidden /> : i === stage ? <Dot size={22} aria-hidden /> : <Circle size={16} aria-hidden />}
          <span>{s}</span>
        </li>
      ))}
    </ol>
  );
}
