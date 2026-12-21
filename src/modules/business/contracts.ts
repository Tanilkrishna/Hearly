import { z } from "zod";
export const categories = ["SALON","RESTAURANT","RETAIL","REPAIR","HOME_SERVICES","FITNESS","OTHER"] as const;
export const languages = ["en","te","hi","ta","kn"] as const;
export const methods = ["TEXT","RATING","VOICE"] as const;
const timezone = z.string().max(64).refine(value=>{try{if(!/^(?:UTC|[A-Za-z_+-]+\/[A-Za-z0-9_+\-/]+)$/.test(value))return false;new Intl.DateTimeFormat("en",{timeZone:value});return true;}catch{return false;}});
const profile = z.object({
  name:z.string().trim().min(2).max(120),
  category:z.enum(categories), defaultLanguage:z.enum(languages), timezone,
  locationName:z.string().trim().min(2).max(120),
  address:z.string().trim().max(300).nullable(),
}).strict();
export const createBusinessSchema = profile;
export const updateBusinessSchema = profile.extend({
  enabledMethods:z.array(z.enum(methods)).max(3).refine(values=>new Set(values).size===values.length),
  collectionEnabled:z.boolean(),
}).strict().refine(v=>!v.collectionEnabled||v.enabledMethods.length>0,"Enable at least one feedback method");
export type CreateBusiness = z.infer<typeof createBusinessSchema>;
export type UpdateBusiness = z.infer<typeof updateBusinessSchema>;
