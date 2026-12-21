import {notFound} from "next/navigation";
import {tokenSchema} from "@/modules/feedback/contracts";
import {resolvePublicLink} from "@/modules/feedback/service";
import {RequestError} from "@/modules/business/http";
import FeedbackForm from "./feedback-form";
export const dynamic="force-dynamic";
export default async function FeedbackPage({params}:{params:Promise<{token:string}>}){
  const {token}=await params;if(!tokenSchema.safeParse(token).success)notFound();
  let link:Awaited<ReturnType<typeof resolvePublicLink>>;
  try {link=await resolvePublicLink(token);}
  catch(error){if(error instanceof RequestError&&error.status===404)notFound();throw error;}
  return <FeedbackForm link={link} token={token}/>;
}
