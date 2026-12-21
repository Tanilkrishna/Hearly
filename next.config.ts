import type { NextConfig } from "next";
const config: NextConfig = {
  poweredByHeader:false,
  async headers(){return [
    {source:"/:path*",headers:[{key:"Referrer-Policy",value:"no-referrer"},{key:"X-Content-Type-Options",value:"nosniff"},{key:"X-Frame-Options",value:"DENY"},{key:"Permissions-Policy",value:"camera=(), geolocation=(), microphone=(self)"},{key:"Cross-Origin-Opener-Policy",value:"same-origin"},{key:"X-DNS-Prefetch-Control",value:"off"},{key:"Content-Security-Policy",value:"object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"}]},
    {source:"/account",headers:[{key:"Cache-Control",value:"no-store"}]},
    {source:"/privacy",headers:[{key:"Cache-Control",value:"no-store"}]},
    {source:"/business/:path*",headers:[{key:"Cache-Control",value:"no-store"}]},
  ];},
};
export default config;
