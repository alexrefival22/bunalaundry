import { computePartnerInvoiceTotals } from "./pricing";
import { PAYMENT_METHODS } from "./domain";
export type BillableOrder = {id:string;orderNo:string;receivedAt:string;total:number;paidAmount:number;dueAmount:number;status:string;paymentStatus:string;itemCount:number};
export function invoiceRange(from:string,to:string):{periodStart:string;periodEnd:string} {
 const valid=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(new Date(value+"T00:00:00Z").getTime())&&new Date(value+"T00:00:00Z").toISOString().slice(0,10)===value;
 if(!valid(from)||!valid(to))throw new Error("Isi tanggal awal dan akhir yang valid (YYYY-MM-DD).");
 const periodStart=new Date(from+"T00:00:00+07:00"),periodEnd=new Date(to+"T23:59:59+07:00");
 if(periodEnd<periodStart)throw new Error("Tanggal akhir harus setelah tanggal awal.");
 if(periodEnd.getTime()-periodStart.getTime()>366*86400000)throw new Error("Periode invoice maksimal satu tahun.");
 return {periodStart:periodStart.toISOString(),periodEnd:periodEnd.toISOString()};
}
export function partnerInvoicePreview(orders:BillableOrder[],selected:string[],type:string,input:string) {
 const chosen=orders.filter(order=>selected.includes(order.id));
 const value=type?Number(input||"0"):0;
 return computePartnerInvoiceTotals(chosen,Number.isSafeInteger(value)&&value>=0?value:0,type==="PERCENT"?"PERCENT":type==="FIXED"?"FIXED":null);
}
export function partnerInvoicePayload(draft:{partnerId:string;from:string;to:string;discountType:string;discountInput:string;notes:string;selected:string[];sendNotification:boolean},orders:BillableOrder[]) {
 if(!draft.partnerId)throw new Error("Pilih mitra terlebih dahulu.");
 const range=invoiceRange(draft.from,draft.to),selected=[...new Set(draft.selected)];
 // An empty array means all eligible orders on the server. Never send it when
 // the user explicitly deselected everything.
 if(selected.length===0)throw new Error("Pilih minimal satu pesanan yang akan ditagihkan.");
 if(selected.some(id=>!orders.some(order=>order.id===id)))throw new Error("Daftar pesanan berubah. Muat ulang sebelum menerbitkan invoice.");
 if(draft.discountType&&!['PERCENT','FIXED'].includes(draft.discountType))throw new Error("Jenis diskon tidak valid.");
 const discount=draft.discountType?Number(draft.discountInput||"0"):0;
 if(!Number.isSafeInteger(discount)||discount<0||discount>2000000000)throw new Error("Diskon harus berupa angka bulat minimal 0.");
 if(draft.discountType==="PERCENT"&&discount>100)throw new Error("Diskon persen maksimal 100%.");
 if(draft.notes.trim().length>500)throw new Error("Catatan maksimal 500 karakter.");
 return {...range,partnerId:draft.partnerId,discountType:draft.discountType||null,discount,notes:draft.notes.trim(),orderIds:selected,sendNotification:draft.sendNotification};
}
export function wibDateTimeNow():string {return new Date(Date.now()+7*3600000).toISOString().slice(0,16);}
export function partnerPaymentPayload(values:{amount:string;method:string;reference:string;note:string;paidAt:string;sendNotification:boolean},due:number) {
 const amount=Number(values.amount);
 if(!values.amount.trim()||!Number.isSafeInteger(amount)||amount<=0||amount>due)throw new Error("Nominal pembayaran harus angka bulat, lebih dari 0 dan tidak melebihi sisa tagihan.");
 if(!PAYMENT_METHODS.some(method=>method.value===values.method))throw new Error("Metode pembayaran tidak valid.");
 if(values.reference.trim().length>80||values.note.trim().length>200)throw new Error("Referensi maksimal 80 dan catatan maksimal 200 karakter.");
 let paidAt:string|null=null;
 if(values.paidAt){
  const value=new Date(values.paidAt+":00+07:00");
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(values.paidAt)||Number.isNaN(value.getTime())||new Date(value.getTime()+7*3600000).toISOString().slice(0,16)!==values.paidAt)throw new Error("Tanggal pembayaran tidak valid. Gunakan YYYY-MM-DDTHH:mm (WIB).");
  paidAt=value.toISOString();
 }
 return {amount,method:values.method,reference:values.reference.trim(),note:values.note.trim(),paidAt,sendNotification:values.sendNotification};
}
