// Customer collection is blocked on non-loopback origins until production/privacy gates close.
export function sandboxCollectionEnabled(source:Record<string,string|undefined>=process.env) {
  if(source.FEEDBACK_SANDBOX_ENABLED!=="true")return false;
  if(source.HEARLY_RELEASE_MODE&&source.HEARLY_RELEASE_MODE!=="local")return false;
  try {
    if(source.DATABASE_URL){
      const db=new URL(source.DATABASE_URL);
      if(!["postgres:","postgresql:"].includes(db.protocol)||!["localhost","127.0.0.1"].includes(db.hostname)||!/^hearly_(?:dev|test(?:_[a-z0-9_]+)?)$/.test(decodeURIComponent(db.pathname.slice(1))))return false;
    }
    const u=new URL(source.BETTER_AUTH_URL??"");return u.protocol==="http:"&&["localhost","127.0.0.1"].includes(u.hostname)&&!u.username&&!u.password&&u.pathname==="/"&&!u.search&&!u.hash;}catch{return false;}
}
