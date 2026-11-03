import { beforeEach,describe,expect,it,vi } from "vitest";
const mocked=vi.hoisted(()=>({partner:vi.fn(),orders:vi.fn(),create:vi.fn(),transaction:vi.fn(),settings:vi.fn(),notify:vi.fn(),audit:vi.fn(),number:vi.fn()}));
vi.mock("@/lib/db",()=>({prisma:{partner:{findUnique:mocked.partner},$transaction:mocked.transaction}}));
vi.mock("@/lib/settings",()=>({getSettings:mocked.settings}));
vi.mock("@/lib/whatsapp",()=>({sendPartnerInvoiceNotification:mocked.notify}));
vi.mock("@/lib/audit",()=>({writeAudit:mocked.audit}));
vi.mock("@/lib/numbering",()=>({nextDocNumber:mocked.number}));
vi.mock("@/lib/orders",()=>({docPrefixes:()=>({})}));
import { createPartnerInvoice } from "@/lib/partner-invoices";
import { partnerInvoiceSchema } from "@/lib/validation";
const tx={order:{findMany:mocked.orders,update:vi.fn()},partnerInvoice:{create:mocked.create}};
let provider="gateway";
beforeEach(()=>{
 vi.clearAllMocks();provider="gateway";
 mocked.partner.mockResolvedValue({id:"partner-1",name:"Hotel QA",code:"P-1",status:"ACTIVE",paymentTermDays:14,billingCycle:"MONTHLY"});
 mocked.orders.mockResolvedValue([{id:"order-1",orderNo:"O-1",receivedAt:new Date("2026-11-03T00:00:00Z"),status:"READY",paymentStatus:"UNPAID",total:100000,paidAmount:0,dueAmount:100000,discountAmount:0,items:[]}]);
 mocked.transaction.mockImplementation(async(fn: (client:typeof tx)=>Promise<unknown>)=>fn(tx));
 mocked.create.mockImplementation(async({data}:any)=>({id:"invoice-1",...data}));
 mocked.settings.mockImplementation(async()=>({businessName:"QA Laundry",whatsappProvider:provider}));
 mocked.notify.mockResolvedValue({id:"n-1",status:"SIMULATED"});
 mocked.number.mockResolvedValue("INV-1");
});
const input=(flag?:boolean)=>({partnerId:"partner-1",periodStart:new Date("2026-11-01T00:00:00Z"),periodEnd:new Date("2026-11-30T23:59:59Z"),discount:0,notes:null,orderIds:["order-1"],...(flag===undefined?{}:{sendNotification:flag})});
const actor={id:"owner-1",name:"Owner",email:"qa@example.test",role:"OWNER",partnerId:null} as any;
describe("partner invoice notification opt-in",()=>{
 it("preserves default web notification behavior",async()=>{
  expect(partnerInvoiceSchema.parse(input()).sendNotification).toBe(true);
  const result=await createPartnerInvoice(input(),actor);
  expect(result.notification?.status).toBe("SIMULATED");expect(mocked.notify).toHaveBeenCalledWith(expect.objectContaining({tx,invoiceId:"invoice-1"}));
 });
 it.each(["gateway","meta"])("unchecked flag skips %s notification while issuing invoice",async(value)=>{
  provider=value;const result=await createPartnerInvoice(input(false),actor);
  expect(result.id).toBe("invoice-1");expect(result.notification).toBeNull();expect(mocked.notify).not.toHaveBeenCalled();expect(mocked.create).toHaveBeenCalledOnce();
 });
 it("non-gateway delivery runs after the transaction and preserves committed invoice on delivery failure",async()=>{
  provider="meta";let committed=false;
  mocked.transaction.mockImplementation(async(fn: (client:typeof tx)=>Promise<unknown>)=>{const result=await fn(tx);committed=true;return result;});
  mocked.notify.mockImplementation(async()=>{expect(committed).toBe(true);throw new Error("Provider unavailable");});
  const log=vi.spyOn(console,"error").mockImplementation(()=>{});
  try {const result=await createPartnerInvoice(input(true),actor);expect(result.id).toBe("invoice-1");expect(result.notification?.status).toBe("FAILED");} finally {log.mockRestore();}
 });
});
