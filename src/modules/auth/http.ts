import type { createAuth } from "./server";
export async function handleAuthRequest(request:Request,auth:ReturnType<typeof createAuth>,origin:string){
  if(request.method==="POST"&&request.headers.get("origin")!==origin)return Response.json({message:"Origin rejected"},{status:403,headers:{"Cache-Control":"no-store"}});
  const headers=new Headers(request.headers);
  // Reject client-supplied IP metadata until a verified ingress contract exists.
  headers.delete("x-hearly-verified-client-ip");
  const response=await auth.handler(new Request(request,{headers}));
  response.headers.set("Cache-Control","no-store");
  return response;
}
