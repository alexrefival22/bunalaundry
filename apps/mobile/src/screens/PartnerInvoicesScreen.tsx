import React,{useEffect,useRef,useState} from "react";
import { Alert,Text,View } from "react-native";
import { ApiRejection,request,writeOnce } from "../api";
import { Action,Feedback,Input,Panel,confirmAction,ui } from "../components/CompactUI";
import { Dropdown,NotificationToggle } from "../components/FormControls";
import { Touch } from "../components/Touch";
import { PartnerChoice } from "./ManagementScreen";
import { PARTNER_INVOICE_STATUS_LABELS,PAYMENT_METHODS,ORDER_STATUS_LABELS } from "../domain";
import { notificationFeedback } from "../checkout";
import { sharePdf,printPdf } from "../documents";
import { money } from "../theme";
import { wibDateInput,type ManagementUser } from "../management";
import { invoiceRange,partnerInvoicePayload,partnerInvoicePreview,partnerPaymentPayload,wibDateTimeNow,type BillableOrder } from "../partner-billing";

type AnyRow=Record<string,any>;
type Props={user:ManagementUser;onOpenOrder?:(id:string)=>void;onChanged?:()=>void};
export function PartnerInvoicesScreen(props:Props) {
 if(!props.user.permissions.includes("partner.invoice"))return <Text style={ui.error}>Anda tidak memiliki akses invoice mitra.</Text>;
 return <PartnerInvoices {...props}/>;
}
function PartnerInvoices({onOpenOrder,onChanged}:Props) {
 const [rows,setRows]=useState<AnyRow[]>([]),[page,setPage]=useState(1),[pages,setPages]=useState(1),[q,setQ]=useState(""),[status,setStatus]=useState(""),[month,setMonth]=useState(""),[partnerId,setPartnerId]=useState(""),[filterPartner,setFilterPartner]=useState(false);
 const [loaded,setLoaded]=useState(""),[reload,setReload]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(""),[detail,setDetail]=useState<AnyRow|null>(null),[create,setCreate]=useState(false),[pay,setPay]=useState(false),[voiding,setVoiding]=useState(false),[reason,setReason]=useState("");
 const gate=useRef(false),key=JSON.stringify([page,q,status,month,partnerId,reload]);
 useEffect(()=>{
  let active=true;
  const timer=setTimeout(()=>{void request(`/api/partner-invoices?page=${page}&pageSize=10&q=${encodeURIComponent(q)}&status=${status}&month=${encodeURIComponent(month)}&partnerId=${encodeURIComponent(partnerId)}`).then(data=>{if(active){setRows(data.rows||[]);setPages(data.pageCount||Math.max(1,Math.ceil((data.total||0)/10)));setError("");}}).catch((e:unknown)=>{if(active)setError(e instanceof Error?e.message:"Invoice belum dapat dimuat.");}).finally(()=>{if(active)setLoaded(key);});},250);
  return()=>{active=false;clearTimeout(timer);};
 },[page,q,status,month,partnerId,reload,key]);
 const refresh=()=>{setReload(value=>value+1);onChanged?.();};
 async function act(fn:()=>Promise<void>){if(gate.current)return;gate.current=true;setBusy(true);setError("");try{await fn();}catch(e){setError(e instanceof Error?e.message:"Tindakan belum berhasil.");}finally{gate.current=false;setBusy(false);}}
 async function open(id:string){await act(async()=>{setDetail(await request(`/api/partner-invoices/${encodeURIComponent(id)}`));setPay(false);setVoiding(false);setReason("");});}
 if(create)return <PartnerInvoiceCreate onCancel={()=>{setCreate(false);refresh();}} onCreated={id=>{setCreate(false);refresh();void open(id);}}/>;
 if(detail){
  const invoice=detail.invoice,due=Number(detail.dueAmount||0),pdfPath=`/api/partner-invoices/${encodeURIComponent(invoice.id)}/pdf`;
  return <View style={ui.screen}>
   <Action title="‹ Kembali ke invoice mitra" disabled={busy} onPress={()=>{setDetail(null);setPay(false);setVoiding(false);setError("");refresh();}}/>
   <Feedback busy={busy} error={error}/>
   <Panel><Text style={ui.title}>{invoice.invoiceNo}</Text><Text style={ui.heading}>{detail.partner.name}</Text><Text style={ui.muted}>{detail.partner.code} · {detail.partner.picName||"Tanpa PIC"}</Text><Text style={ui.body}>{(PARTNER_INVOICE_STATUS_LABELS as Record<string,string>)[invoice.status]||invoice.status}{detail.overdue?" · Lewat jatuh tempo":""}</Text><Text style={ui.muted}>Periode {wibDateInput(invoice.periodStart)} – {wibDateInput(invoice.periodEnd)}</Text><Text style={ui.muted}>Terbit {wibDateInput(invoice.issuedAt)} · Jatuh tempo {wibDateInput(invoice.dueAt)}</Text><Text style={ui.body}>Subtotal {money(invoice.subtotal)}</Text><Text style={ui.body}>Diskon {invoice.discountType==="PERCENT"?`${invoice.discountValue}% · `:""}−{money(invoice.discount)}</Text><Text style={ui.heading}>Total {money(invoice.total)}</Text><Text style={ui.body}>Dibayar {money(invoice.paidAmount)} · Sisa {money(due)}</Text>{!!invoice.notes&&<Text style={ui.body}>{invoice.notes}</Text>}<Text style={ui.muted}>Diterbitkan oleh {invoice.createdByName}. Nilai dokumen mengikuti snapshot invoice.</Text></Panel>
   <View style={ui.actions}><Action title="Simpan / bagikan PDF" disabled={busy} onPress={()=>void act(async()=>{await sharePdf(pdfPath,invoice.invoiceNo);})}/><Action title="Print invoice" disabled={busy} onPress={()=>void act(async()=>{await printPdf(pdfPath,invoice.invoiceNo);})}/></View>
   <Panel><Text style={ui.heading}>Pesanan ditagihkan ({detail.orders.length})</Text>{detail.orders.map((order:AnyRow)=><View key={order.id} style={ui.row}><Text style={ui.heading}>{order.orderNo}</Text><Text style={ui.muted}>{wibDateInput(order.receivedAt)} · {(ORDER_STATUS_LABELS as Record<string,string>)[order.status]||order.status}</Text>{order.items.map((item:AnyRow,index:number)=><Text key={index} style={ui.body}>{item.serviceName} · {item.quantity} {item.serviceUnit} · {money(item.lineTotal)}</Text>)}<Text style={ui.body}>Nominal ditagihkan {money(order.amount)}</Text>{onOpenOrder&&<Action title={`Buka ${order.orderNo}`} disabled={busy} onPress={()=>onOpenOrder(order.id)}/>}</View>)}</Panel>
   <Panel><Text style={ui.heading}>Riwayat pembayaran</Text>{detail.payments.length===0?<Text style={ui.muted}>Belum ada pembayaran.</Text>:detail.payments.map((payment:AnyRow)=><View key={payment.id} style={ui.row}><Text style={ui.body}>{payment.receiptNo} · {money(payment.amount)}</Text><Text style={ui.muted}>{wibDateInput(payment.paidAt)} · {PAYMENT_METHODS.find(method=>method.value===payment.method)?.label||payment.method} · {payment.receivedByName}</Text>{payment.orderNo&&<Text style={ui.muted}>Alokasi {payment.orderNo}</Text>}{payment.reference&&<Text style={ui.muted}>Referensi: {payment.reference}</Text>}{payment.note&&<Text style={ui.body}>{payment.note}</Text>}</View>)}</Panel>
   {invoice.status!=="PAID"&&invoice.status!=="VOID"&&due>0&&(pay?<PartnerInvoicePayment key={`${invoice.id}:${invoice.paidAmount}`} id={invoice.id} due={due} onCancel={()=>setPay(false)} onPaid={async()=>{const fresh=await request(`/api/partner-invoices/${invoice.id}`);setDetail(fresh);setPay(false);refresh();}}/>:<Action title="Catat pembayaran mitra" primary disabled={busy} onPress={()=>setPay(true)}/>)}
   {invoice.status!=="VOID"&&Number(invoice.paidAmount)===0&&(voiding?<Panel><Text style={ui.heading}>Batalkan invoice</Text><Input label="Alasan pembatalan" value={reason} onChangeText={setReason} maxLength={240} multiline disabled={busy}/><Text style={ui.muted}>Invoice menjadi VOID. Pesanan dilepas agar dapat ditagihkan kembali; dokumen lama tetap tersimpan.</Text><View style={ui.actions}><Action title="Kembali" disabled={busy} onPress={()=>setVoiding(false)}/><Action title="Konfirmasi VOID" disabled={busy||reason.trim().length<3} onPress={()=>confirmAction(`Batalkan invoice ${invoice.invoiceNo}?`,()=>void act(async()=>{await writeOnce(`/api/partner-invoices/${invoice.id}/void`,{reason:reason.trim()});setDetail(await request(`/api/partner-invoices/${invoice.id}`));setVoiding(false);refresh();}))}/></View></Panel>:<Action title="Batalkan invoice (VOID)" disabled={busy} onPress={()=>setVoiding(true)}/>)}
  </View>;
 }
 return <View style={ui.screen}>
  <Text style={ui.title}>Invoice mitra</Text><Action title="+ Terbitkan invoice mitra" primary disabled={busy} onPress={()=>{setCreate(true);setError("");}}/>
  <Input label="Cari invoice / mitra" value={q} onChangeText={value=>{setQ(value);setPage(1);}}/>
  <Dropdown label="Status invoice" value={status} options={[{value:"",label:"Semua"},...Object.entries(PARTNER_INVOICE_STATUS_LABELS).map(([value,label])=>({value,label}))]} onChange={value=>{setStatus(value);setPage(1);}}/>
  <Input label="Bulan terbit YYYY-MM (opsional)" value={month} maxLength={7} onChangeText={value=>{setMonth(value);setPage(1);}}/>
  <Action title={filterPartner?"Tutup filter mitra":"Filter mitra"} onPress={()=>setFilterPartner(!filterPartner)}/>{filterPartner&&<><PartnerChoice value={partnerId} initialLabel="" disabled={busy} onChange={value=>{setPartnerId(value);setPage(1);}}/>{!!partnerId&&<Action title="Semua mitra" onPress={()=>{setPartnerId("");setPage(1);}}/>}</>}
  <Feedback busy={busy||loaded!==key} error={error}/>
  {loaded===key&&!error&&rows.length===0&&<Text style={ui.muted}>Belum ada invoice sesuai pencarian.</Text>}
  {loaded===key&&!error&&rows.map(row=><Touch accessibilityRole="button" accessibilityLabel={`Buka invoice mitra ${row.invoiceNo}`} key={row.id} onPress={()=>void open(row.id)} disabled={busy} style={ui.row}><Text style={ui.heading}>{row.invoiceNo}</Text><Text style={ui.body}>{row.partnerName}</Text><Text style={ui.muted}>{row.orderCount} pesanan · {(PARTNER_INVOICE_STATUS_LABELS as Record<string,string>)[row.status]||row.status}{row.overdue?" · Terlambat":""}</Text><Text style={ui.body}>{money(row.total)} · Sisa {money(row.dueAmount)}</Text></Touch>)}
  <View style={ui.actions}><Action title="‹ Sebelumnya" disabled={busy||loaded!==key||page<=1} onPress={()=>setPage(page-1)}/><Text style={ui.muted}>{page}/{pages}</Text><Action title="Berikutnya ›" disabled={busy||loaded!==key||page>=pages} onPress={()=>setPage(page+1)}/></View><Action title="Segarkan" disabled={busy} onPress={refresh}/>
 </View>;
}

function PartnerInvoiceCreate({onCancel,onCreated}:{onCancel:()=>void;onCreated:(id:string)=>void}) {
 const [partnerId,setPartnerId]=useState(""),[from,setFrom]=useState(wibDateInput().slice(0,7)+"-01"),[to,setTo]=useState(wibDateInput()),[discountType,setDiscountType]=useState(""),[discountInput,setDiscountInput]=useState("0"),[notes,setNotes]=useState(""),[notify,setNotify]=useState(true);
 const [orders,setOrders]=useState<BillableOrder[]>([]),[selected,setSelected]=useState<string[]>([]),[page,setPage]=useState(1),[loaded,setLoaded]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false),[reload,setReload]=useState(0);
 const gate=useRef(false),mounted=useRef(true),key=JSON.stringify([partnerId,from,to,reload]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
  if(!partnerId)return;let active=true;
  const timer=setTimeout(()=>{
   try{invoiceRange(from,to);}catch(e){setError((e as Error).message);setLoaded(key);setOrders([]);setSelected([]);return;}
   void request(`/api/partner-invoices/billable?partnerId=${encodeURIComponent(partnerId)}&from=${from}&to=${to}`).then(data=>{if(active){setOrders(data.orders||[]);setSelected((data.orders||[]).map((order:BillableOrder)=>order.id));setPage(1);setError("");}}).catch((e:unknown)=>{if(active){setOrders([]);setSelected([]);setError(e instanceof Error?e.message:"Pesanan belum dapat dimuat.");}}).finally(()=>{if(active)setLoaded(key);});
  },300);return()=>{active=false;clearTimeout(timer);};
 },[partnerId,from,to,reload,key]);
 const pending=!!partnerId&&loaded!==key,preview=partnerInvoicePreview(orders,selected,discountType,discountInput),visible=orders.slice((page-1)*5,page*5),pages=Math.max(1,Math.ceil(orders.length/5));
 async function save(){
  if(gate.current||pending||uncertain)return;
  let payload;try{payload=partnerInvoicePayload({partnerId,from,to,discountType,discountInput,notes,selected,sendNotification:notify},orders);}catch(e){setError((e as Error).message);return;}
  gate.current=true;setBusy(true);setError("");
  try{const result=await writeOnce("/api/partner-invoices",payload);if(mounted.current){Alert.alert("Invoice diterbitkan",result.invoiceNo+notificationFeedback(result.notification,notify));onCreated(result.id);}}
  catch(e){if(mounted.current){setError(e instanceof Error?e.message:"Invoice belum berhasil diterbitkan.");setUncertain(!(e instanceof ApiRejection&&e.status>=400&&e.status<500&&e.status!==408));}}
  finally{gate.current=false;if(mounted.current)setBusy(false);}
 }
 return <View style={ui.screen}>
  <Text style={ui.title}>Terbitkan invoice mitra</Text><PartnerChoice value={partnerId} initialLabel="" disabled={busy||uncertain} onChange={setPartnerId}/>
  <Input label="Periode mulai YYYY-MM-DD" value={from} onChangeText={setFrom} maxLength={10} disabled={busy||uncertain}/><Input label="Periode akhir YYYY-MM-DD" value={to} onChangeText={setTo} maxLength={10} disabled={busy||uncertain}/>
  <Feedback busy={busy||pending} error={error}/>
  {!!partnerId&&!pending&&<><Text style={ui.heading}>Pilih pesanan ({selected.length}/{orders.length})</Text><View style={ui.actions}><Action title="Pilih semua" disabled={busy} onPress={()=>setSelected(orders.map(order=>order.id))}/><Action title="Kosongkan pilihan" disabled={busy} onPress={()=>setSelected([])}/><Action title="Muat ulang" disabled={busy} onPress={()=>setReload(value=>value+1)}/></View>{orders.length===0&&<Text style={ui.muted}>Tidak ada pesanan yang dapat ditagihkan pada periode ini.</Text>}{visible.map(order=><Panel key={order.id}><NotificationToggle label={order.orderNo} value={selected.includes(order.id)} disabled={busy} onChange={checked=>setSelected(current=>checked?[...current,order.id]:current.filter(id=>id!==order.id))}/><Text style={ui.muted}>{wibDateInput(order.receivedAt)} · {order.itemCount} item · Sisa {money(order.dueAmount)}</Text></Panel>)}<View style={ui.actions}><Action title="‹ Pesanan sebelumnya" disabled={busy||page<=1} onPress={()=>setPage(page-1)}/><Text style={ui.muted}>{page}/{pages}</Text><Action title="Pesanan berikutnya ›" disabled={busy||page>=pages} onPress={()=>setPage(page+1)}/></View></>}
  <Dropdown label="Diskon invoice" value={discountType} disabled={busy} options={[{value:"",label:"Tanpa diskon"},{value:"PERCENT",label:"Persen (%)"},{value:"FIXED",label:"Nominal (Rp)"}]} onChange={setDiscountType}/>{!!discountType&&<Input label={discountType==="PERCENT"?"Diskon (%)":"Diskon (Rp)"} value={discountInput} onChangeText={setDiscountInput} numeric disabled={busy}/>}
  <Panel><Text style={ui.body}>Subtotal {money(preview.subtotal)}</Text><Text style={ui.body}>Diskon −{money(preview.discount)}</Text><Text style={ui.heading}>Total {money(preview.total)}</Text><Text style={ui.muted}>Angka final diperiksa kembali server; pilihan pesanan dapat berubah jika sudah ditagihkan perangkat lain.</Text></Panel>
  <Input label="Catatan invoice" value={notes} onChangeText={setNotes} maxLength={500} multiline disabled={busy}/><NotificationToggle label="Kirim WhatsApp invoice mitra" value={notify} onChange={setNotify} disabled={busy}/>
  {uncertain&&<Text style={ui.error}>Hasil penerbitan belum pasti. Periksa daftar invoice sebelum mengulang; data tidak dikirim ulang otomatis.</Text>}
  <View style={ui.actions}><Action title="Kembali" disabled={busy} onPress={onCancel}/><Action title="Terbitkan invoice" primary disabled={busy||pending||selected.length===0||!partnerId||uncertain} onPress={()=>confirmAction("Terbitkan invoice dari pesanan yang dipilih?",()=>void save())}/></View>
 </View>;
}

function PartnerInvoicePayment({id,due,onCancel,onPaid}:{id:string;due:number;onCancel:()=>void;onPaid:()=>Promise<void>}) {
 const [amount,setAmount]=useState(String(due)),[method,setMethod]=useState("TRANSFER"),[reference,setReference]=useState(""),[note,setNote]=useState(""),[paidAt,setPaidAt]=useState(wibDateTimeNow()),[notify,setNotify]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[recorded,setRecorded]=useState(false),[uncertain,setUncertain]=useState(false);
 const gate=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 async function save(){if(gate.current||recorded||uncertain)return;let payload;try{payload=partnerPaymentPayload({amount,method,reference,note,paidAt,sendNotification:notify},due);}catch(e){setError((e as Error).message);return;}gate.current=true;setBusy(true);setError("");let committed=false;try{const result=await writeOnce(`/api/partner-invoices/${encodeURIComponent(id)}/payments`,payload);committed=true;if(!mounted.current)return;setRecorded(true);Alert.alert("Pembayaran tersimpan",notificationFeedback(result.notification,notify)||"Pembayaran berhasil dicatat.");await onPaid();}catch(e){if(mounted.current){setError(committed?"Pembayaran sudah tersimpan, tetapi invoice belum dapat disegarkan. Periksa invoice; jangan catat pembayaran ulang.":e instanceof Error?e.message:"Hasil pembayaran belum dapat dipastikan. Periksa invoice sebelum mengulang.");if(!committed)setUncertain(!(e instanceof ApiRejection&&e.status>=400&&e.status<500&&e.status!==408));}}finally{gate.current=false;if(mounted.current)setBusy(false);}}
 return <Panel><Text style={ui.heading}>Catat pembayaran mitra</Text><Text style={ui.body}>Sisa {money(due)}</Text><NotificationToggle label="Bayar lunas" value={Number(amount)===due} onChange={checked=>setAmount(checked?String(due):"")} disabled={busy||recorded||uncertain}/><Input label="Jumlah pembayaran (Rp)" value={amount} onChangeText={setAmount} numeric disabled={busy||recorded||uncertain}/><Dropdown label="Metode pembayaran" value={method} options={[...PAYMENT_METHODS]} onChange={setMethod} disabled={busy||recorded||uncertain}/><Input label="Referensi pembayaran" value={reference} onChangeText={setReference} maxLength={80} disabled={busy||recorded||uncertain}/><Input label="Catatan pembayaran" value={note} onChangeText={setNote} maxLength={200} disabled={busy||recorded||uncertain}/><Input label="Waktu pembayaran WIB (YYYY-MM-DDTHH:mm)" value={paidAt} onChangeText={setPaidAt} maxLength={16} disabled={busy||recorded||uncertain}/><NotificationToggle label="Kirim WhatsApp konfirmasi pembayaran mitra" value={notify} onChange={setNotify} disabled={busy||recorded||uncertain}/><Feedback busy={busy} error={error}/><View style={ui.actions}><Action title="Kembali" disabled={busy} onPress={onCancel}/>{(recorded||uncertain)&&<Action title="Periksa invoice" disabled={busy} onPress={()=>{void onPaid().catch(()=>setError("Invoice belum dapat dimuat. Coba kembali saat koneksi tersedia."));}}/>}<Action title="Simpan pembayaran" primary disabled={busy||recorded||uncertain||!amount.trim()||!Number.isSafeInteger(Number(amount))||Number(amount)<=0||Number(amount)>due} onPress={()=>confirmAction(`Catat pembayaran ${money(Number(amount))}?`,()=>void save())}/></View></Panel>;
}
