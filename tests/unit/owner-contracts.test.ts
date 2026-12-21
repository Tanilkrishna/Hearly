import {expect,it} from "vitest";
import {randomUUID} from "node:crypto";
import {csvCell,decodeCursor,encodeCursor,querySchema,transitions,correctionSchema} from "@/modules/owner/contracts";
it("validates date ranges, page limits and cursors",()=>{
 const businessId=randomUUID(),row={id:randomUUID(),submittedAt:new Date("2026-12-21T13:00:00Z")};
 expect(decodeCursor(encodeCursor(row))).toEqual([row.submittedAt.toISOString(),row.id]);
 expect(decodeCursor("invalid")).toBeNull();
 expect(querySchema.safeParse({businessId,from:"2026-12-22",to:"2026-12-21"}).success).toBe(false);
 expect(querySchema.safeParse({businessId,limit:51}).success).toBe(false);
 expect(querySchema.safeParse({businessId,from:"2026-02-30"}).success).toBe(false);
 expect(querySchema.safeParse({businessId,unknown:"x"}).success).toBe(false);
});
it("neutralizes spreadsheet formulas and escapes delimiters",()=>{
 expect(csvCell("=SUM(A1)")).toBe('"\'=SUM(A1)"');
 expect(csvCell("  +123")).toBe('"\'  +123"');
 expect(csvCell("a,\"b\"")).toBe('"a,""b"""');
 expect(csvCell(null)).toBe('""');
});
it("keeps correction and complaint state contracts bounded",()=>{
 expect(transitions.NEW).not.toContain("RESOLVED");
 expect(transitions.RESOLVED).toContain("IN_PROGRESS");
 expect(correctionSchema.safeParse({businessId:randomUUID(),kind:"TRANSCRIPT",value:" ",expectedVersion:"0"}).success).toBe(false);
});
