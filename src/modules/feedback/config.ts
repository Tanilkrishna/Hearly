// Customer collection is blocked on non-loopback origins until production/privacy gates close.
export function sandboxCollectionEnabled(source:Record<string,string|undefined>=process.env) {
  if(source.FEEDBACK_SANDBOX_ENABLED!=="true")return false;
  try {const u=new URL(source.BETTER_AUTH_URL??"");return u.protocol==="http:"&&["localhost","127.0.0.1"].includes(u.hostname)&&!u.username&&!u.password&&u.pathname==="/"&&!u.search&&!u.hash;}catch{return false;}
}
