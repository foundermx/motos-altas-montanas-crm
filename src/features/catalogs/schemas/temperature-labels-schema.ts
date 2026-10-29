import { z } from "zod";

import { colorSchema, requiredTrimmed } from "@/lib/validation/common";

const level = z.object({ label: requiredTrimmed(30, "Nombre"), color: colorSchema });

/** Names/colors of the three fixed temperature levels (form values = server input). */
export const temperatureLabelsSchema = z
  .object({ cold: level, warm: level, hot: level })
  .superRefine((v, ctx) => {
    const seen = new Map<string, string>();
    for (const key of ["cold", "warm", "hot"] as const) {
      const name = v[key].label.toLowerCase();
      if (seen.has(name)) {
        ctx.addIssue({ code: "custom", message: "Nombre repetido", path: [key, "label"] });
      }
      seen.set(name, key);
    }
  });
export type TemperatureLabelsInput = z.infer<typeof temperatureLabelsSchema>;
