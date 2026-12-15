import { z } from "zod";

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

export const CategoryBody = z.object({
  name: z.string().trim().min(2, "Der Name muss mindestens 2 Zeichen haben.").max(60, "Der Name ist zu lang."),
  abbreviation: optional(12),
  description: optional(240),
});

/** Der Typ wird nur beim Anlegen gesetzt und ist danach unveränderlich. */
export const NewCategoryBody = CategoryBody.extend({ type: z.enum(["CANDIDATE", "CLIP"]).default("CANDIDATE") });
