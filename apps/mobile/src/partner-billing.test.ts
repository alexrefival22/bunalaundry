import { describe,expect,it } from "vitest";
import { invoiceRange,partnerInvoicePayload,partnerInvoicePreview,partnerPaymentPayload,type BillableOrder } from "./partner-billing";
const orders:BillableOrder[]=[{id:"a",orderNo:"O-1",receivedAt:"2026-11-02",status:"READY",paymentStatus:"PARTIAL",total:100000,paidAmount:20000,dueAmount:80000,itemCount:1},{id:"b",orderNo:"O-2",receivedAt:"2026-11-03",status:"READY",paymentStatus:"UNPAID",total:50000,paidAmount:0,dueAmount:50000,itemCount:1}];
const draft={partnerId:"p-1",from:"2026-11-01",to:"2026-11-30",discountType:"PERCENT",discountInput:"10",notes:"Invoice QA",selected:["a","b"],sendNotification:true};
describe("partner billing client contracts",()=>{
 it("uses outstanding balances and canonical discount totals",()=>{
  expect(partnerInvoicePreview(orders,["a","b"],"PERCENT","10")).toMatchObject({subtotal:130000,discount:13000,total:117000});
  expect(partnerInvoicePreview(orders,["a"],"FIXED","5000").total).toBe(75000);
 });
 it("omits stale discount input after choosing no discount",()=>{
  expect(partnerInvoicePreview(orders,["a"],"","999999").total).toBe(80000);
  expect(partnerInvoicePayload({...draft,discountType:"",discountInput:"999999"},orders)).toMatchObject({discount:0,discountType:null});
 });
 it("never sends empty IDs which the server would interpret as every eligible order",()=>{
  expect(()=>partnerInvoicePayload({...draft,selected:[]},orders)).toThrow("Pilih minimal satu");
  expect(()=>partnerInvoicePayload({...draft,selected:["unknown"]},orders)).toThrow("Daftar pesanan berubah");
 });
 it("preserves the independent invoice notification flag and scoped selected IDs",()=>{
  expect(partnerInvoicePayload({...draft,selected:["b","b"],sendNotification:false},orders)).toMatchObject({orderIds:["b"],sendNotification:false,periodStart:"2026-10-31T17:00:00.000Z",periodEnd:"2026-11-30T16:59:59.000Z"});
 });
 it("rejects impossible dates, reverse dates, long invoice windows and excessive percentage",()=>{
  expect(()=>invoiceRange("2026-02-30","2026-03-01")).toThrow("valid");
  expect(()=>invoiceRange("2026-11-03","2026-11-01")).toThrow("setelah");
  expect(()=>invoiceRange("2024-01-01","2026-01-01")).toThrow("satu tahun");
  expect(()=>partnerInvoicePayload({...draft,discountInput:"101"},orders)).toThrow("100%");
 });
 it("records exact full or partial payments without permitting overpayment or decimals",()=>{
  const values={amount:"80000",method:"TRANSFER",reference:" ref ",note:" Uji ",paidAt:"2026-11-03T12:30",sendNotification:false};
  expect(partnerPaymentPayload(values,80000)).toEqual({amount:80000,method:"TRANSFER",reference:"ref",note:"Uji",paidAt:"2026-11-03T05:30:00.000Z",sendNotification:false});
  expect(partnerPaymentPayload({...values,amount:"10000",sendNotification:true},80000).sendNotification).toBe(true);
  expect(()=>partnerPaymentPayload({...values,amount:"80001"},80000)).toThrow("sisa tagihan");
  expect(()=>partnerPaymentPayload({...values,amount:"12.5"},80000)).toThrow("angka bulat");
  expect(()=>partnerPaymentPayload({...values,paidAt:"2026-02-30T12:30"},80000)).toThrow("Tanggal pembayaran");
 });
});
