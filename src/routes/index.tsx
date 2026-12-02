import { createFileRoute } from "@tanstack/react-router";
import PulseCoach from "@/components/pulse/PulseCoach";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Pulse Coach · offline fitness coach with a safety net" },
      { name: "description", content: "A fitness coach that runs offline on a wearable, with a three-step safety net." },
    ],
  }),
  component: PulseCoach,
});
