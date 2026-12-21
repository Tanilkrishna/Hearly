import AccountForm from "./account-form";
export const dynamic="force-dynamic";
export default async function AccountPage({searchParams}:{searchParams:Promise<{token?:string;error?:string}>}){
  const q=await searchParams;return <AccountForm initialToken={typeof q.token==="string"?q.token:""} initialError={Boolean(q.error)}/>;
}
