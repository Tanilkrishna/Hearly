import { z } from "zod";
const schema = z.object({
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url().refine(value => {
    const url = new URL(value);
    return !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash &&
      (url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)));
  }),
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535),
  SMTP_FROM: z.string().email(),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_LOCAL_INSECURE: z.enum(["true", "false"]).default("false"),
}).superRefine((value, ctx) => {
  if (Boolean(value.SMTP_USER) !== Boolean(value.SMTP_PASSWORD)) ctx.addIssue({code:"custom",path:["SMTP_USER"],message:"SMTP credentials must be paired"});
  if (value.SMTP_LOCAL_INSECURE === "true" && (!["localhost","127.0.0.1"].includes(value.SMTP_HOST) || !["localhost","127.0.0.1"].includes(new URL(value.BETTER_AUTH_URL).hostname))) ctx.addIssue({code:"custom",path:["SMTP_LOCAL_INSECURE"],message:"Insecure SMTP is local only"});
});
export function readAuthConfig(source: Record<string,string|undefined> = process.env) {
  const parsed = schema.safeParse(source);
  if (!parsed.success) throw new Error("Invalid authentication configuration: " + parsed.error.issues.map(i=>i.path.join(".")).join(", "));
  return parsed.data;
}
export type AuthConfig = ReturnType<typeof readAuthConfig>;
