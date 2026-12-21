import {isolatedTestDatabase} from "../src/config/env";
import {createDatabase} from "../src/infrastructure/database/client";
import {cleanupExpiredStaging} from "../src/modules/feedback/service";
const db=createDatabase(isolatedTestDatabase());
try{console.log(await cleanupExpiredStaging(db));}finally{await db.$disconnect();}
