import {expect,it} from "vitest";
import {randomUUID} from "node:crypto";
import {mkdtemp,rm,readFile,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {startupOptions,localRuntime} from "@/modules/release/local-runtime";
import {journalConfig,recordDeletionIntent,readDeletionIntents} from "@/modules/privacy/journal";
import {sandboxCollectionEnabled} from "@/modules/feedback/config";
const env={DATABASE_URL:"postgresql://test:test@127.0.0.1/hearly_test_release",BETTER_AUTH_SECRET:"synthetic-test-secret-never-use-live",BETTER_AUTH_URL:"http://127.0.0.1:3100",SMTP_HOST:"localhost",SMTP_PORT:"1025",SMTP_FROM:"test@example.test",FEEDBACK_SANDBOX_ENABLED:"true"};
it("rejects nonlocal runtime and alternate binding",()=>{
 expect(startupOptions(["-p","3100","-H","localhost"],env)).toMatchObject({port:3100,hostname:"127.0.0.1"});
 for(const override of [{DATABASE_URL:"postgresql://test@remote/hearly_test"},{DATABASE_URL:"postgresql://test@localhost/customer"},{HEARLY_RELEASE_MODE:"production"},{AI_PIPELINE_MODE:"live"},{SMTP_HOST:"remote"},{BETTER_AUTH_URL:"https://example.test"}])expect(()=>localRuntime({...env,...override})).toThrow();
 expect(()=>startupOptions(["-H","0.0.0.0"],env)).toThrow("NON_LOOPBACK_BIND_REJECTED");
 expect(()=>startupOptions(["-p","3101"],env)).toThrow("ORIGIN_PORT_MISMATCH");
 expect(sandboxCollectionEnabled({...env,DATABASE_URL:"postgresql://test@remote/hearly_test"})).toBe(false);
});
it("persists one signed intent, rejects malformed config and tampering",async()=>{
 const directory=await mkdtemp(join(tmpdir(),"hearly-ledger-")),key="ab".repeat(32);
 try{
  expect(()=>journalConfig({HEARLY_DELETION_LEDGER_DIR:directory})).toThrow();
  expect(()=>journalConfig({HEARLY_DELETION_LEDGER_DIR:"relative",HEARLY_DELETION_LEDGER_KEY:key})).toThrow();
  const config=journalConfig({HEARLY_DELETION_LEDGER_DIR:directory,HEARLY_DELETION_LEDGER_KEY:key})!;
  const resource={id:randomUUID(),businessId:randomUUID(),sessionId:randomUUID()};
  await recordDeletionIntent(resource,"DELETE",config);
  await recordDeletionIntent(resource,"WITHDRAW",config);
  expect(await readDeletionIntents(config)).toMatchObject([{feedbackId:resource.id,reason:"DELETE"}]);
  await expect(recordDeletionIntent({...resource,businessId:randomUUID()},"DELETE",config)).rejects.toThrow("DELETION_LEDGER_ID_CONFLICT");
  const file=join(directory,resource.id+".json"),entry=JSON.parse(await readFile(file,"utf8"));
  entry.intent.reason="RETENTION";await writeFile(file,JSON.stringify(entry));
  await expect(readDeletionIntents(config)).rejects.toThrow("INVALID_DELETION_LEDGER_SIGNATURE");
 }finally{await rm(directory,{recursive:true,force:true});}
});
