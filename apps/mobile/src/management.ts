import { BILLING_CYCLES, EXPENSE_CATEGORIES, PAYMENT_METHODS, ROLE_LABELS, ROLES, UNITS } from "./domain";

export type ManagementResource = "customers" | "services" | "treatments" | "partners" | "expenses" | "targets" | "users";
export type ManagementUser = { role: string; permissions: string[] };
export type RecordRow = Record<string, any>;
export type FormValues = Record<string, string | boolean>;
export type FormField = { key: string; label: string; type?: "number" | "date" | "email" | "password" | "boolean" | "select" | "multiline" | "partner"; required?: boolean; min?: number; max?: number; initial?: string | boolean; options?: {value: string; label: string}[]; createOnly?: boolean; editOnly?: boolean };
type ResourceDefinition = { title: string; singular: string; view: string; manage: string; edit: boolean; remove: boolean; fields: FormField[]; help?: string };
const text = (key: string, label: string, max: number, required = false, min = 0): FormField => ({key,label,max,required,min});
const active: FormField = {key:"active", label:"Aktif", type:"boolean", initial:true};
const contact: FormField[] = [text("phone","Nomor WhatsApp / telepon",24), {...text("email","Email",160),type:"email"}, {...text("address","Alamat",400),type:"multiline"}];
const notes = (key = "notes", max = 500): FormField => ({...text(key,"Catatan",max),type:"multiline"});
export const managementDefinitions: Record<ManagementResource, ResourceDefinition> = {
 customers:{title:"Pelanggan",singular:"pelanggan",view:"customers.view",manage:"customers.manage",edit:true,remove:true,fields:[text("name","Nama pelanggan",120,true,2),...contact,notes(),active]},
 services:{title:"Layanan & harga",singular:"layanan",view:"services.view",manage:"services.manage",edit:true,remove:true,fields:[text("code","Kode layanan (opsional)",32),text("name","Nama layanan",120,true,2),{...text("category","Kategori",60,true,2),initial:"Cuci"},{key:"unit",label:"Satuan",type:"select",initial:"KG",options:[...UNITS]},{key:"price",label:"Harga (Rp)",type:"number",initial:"0",required:true},{key:"estimatedHours",label:"Estimasi selesai (jam)",type:"number",initial:"48",min:1,max:720,required:true},{...text("description","Deskripsi",300),type:"multiline"},active]},
 treatments:{title:"Treatment",singular:"treatment",view:"services.view",manage:"services.manage",edit:true,remove:true,fields:[text("name","Nama treatment",120,true,2),{key:"price",label:"Harga (Rp)",type:"number",initial:"0",required:true},{...text("description","Deskripsi",300),type:"multiline"},active]},
 partners:{title:"Mitra",singular:"mitra",view:"partners.view",manage:"partners.manage",edit:true,remove:false,help:"Mitra yang sudah tercatat dapat dinonaktifkan lewat Ubah. Riwayat transaksi tetap tersimpan.",fields:[text("name","Nama mitra",140,true,2),text("picName","Nama penanggung jawab",120),...contact,text("category","Kategori mitra",60),{key:"status",label:"Status",type:"select",initial:"ACTIVE",options:[{value:"ACTIVE",label:"Aktif"},{value:"INACTIVE",label:"Nonaktif"}]},{key:"startDate",label:"Tanggal mulai (YYYY-MM-DD)",type:"date"},{key:"paymentTermDays",label:"Tempo pembayaran (hari)",type:"number",initial:"14",min:0,max:365,required:true},{key:"creditLimit",label:"Batas kredit (Rp)",type:"number",initial:"0",required:true},{key:"billingCycle",label:"Siklus tagihan",type:"select",initial:"MONTHLY",options:[...BILLING_CYCLES]},notes()]},
 expenses:{title:"Pengeluaran",singular:"pengeluaran",view:"expenses.manage",manage:"expenses.manage",edit:false,remove:true,help:"Sesuai web, pengeluaran dapat ditambah atau dihapus. Entri yang sudah dicatat tidak memiliki aksi ubah.",fields:[{key:"date",label:"Tanggal (YYYY-MM-DD)",type:"date",required:true},{key:"category",label:"Kategori",type:"select",initial:EXPENSE_CATEGORIES[0],options:EXPENSE_CATEGORIES.map(value=>({value,label:value}))},text("description","Keterangan",240,true,2),{key:"amount",label:"Jumlah (Rp)",type:"number",initial:"0",min:1,required:true},{key:"method",label:"Metode pembayaran",type:"select",initial:"CASH",options:[...PAYMENT_METHODS]},notes("note",300)]},
 targets:{title:"Target pendapatan",singular:"target",view:"targets.view",manage:"targets.manage",edit:true,remove:true,fields:[{key:"periodType",label:"Periode",type:"select",initial:"MONTHLY",createOnly:true,options:[{value:"DAILY",label:"Harian"},{value:"MONTHLY",label:"Bulanan"},{value:"YEARLY",label:"Tahunan"}]},{...text("periodKey","Periode (YYYY / YYYY-MM / YYYY-MM-DD)",10,true),createOnly:true},{key:"amount",label:"Target (Rp)",type:"number",initial:"0",required:true},notes("note",240)]},
 users:{title:"Karyawan & akun",singular:"akun",view:"users.manage",manage:"users.manage",edit:true,remove:false,help:"Akun dinonaktifkan lewat Ubah, sesuai web. Aturan Owner dan akun sendiri tetap diperiksa server.",fields:[text("name","Nama",120,true,2),{...text("email","Email login",160,true),type:"email"},{key:"password",label:"Kata sandi",type:"password",max:200},{key:"role",label:"Role",type:"select",initial:"CASHIER",options:ROLES.map(value=>({value,label:ROLE_LABELS[value]}))},{key:"partnerId",label:"Mitra terkait",type:"partner"},active]},
};

export function managementResource(path: string): ManagementResource | null {
 const name = path.replace(/^\/api\//, "");
 return Object.hasOwn(managementDefinitions,name) ? name as ManagementResource : null;
}
export function managementAccess(resource: ManagementResource, user: ManagementUser) {
 const definition=managementDefinitions[resource];
 const view=user.permissions.includes(definition.view), manage=view&&user.permissions.includes(definition.manage);
 return {view,create:manage,edit:manage&&definition.edit,remove:manage&&definition.remove};
}
export function wibDateInput(value?: string | Date | null): string {
 if (!value) return new Date(Date.now()+7*3600000).toISOString().slice(0,10);
 if(typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value))return value;
 const date=new Date(value);return Number.isNaN(date.getTime()) ? "" : new Date(date.getTime()+7*3600000).toISOString().slice(0,10);
}
export function managementDefaults(resource: ManagementResource, row?: RecordRow): FormValues {
 const values:FormValues={};
 for(const field of managementDefinitions[resource].fields){
  if(field.type==="password"){values[field.key]="";continue;}
  const existing=row?.[field.key];
  values[field.key]=field.type==="boolean" ? (existing===undefined ? field.initial===true : existing===true) : existing===undefined||existing===null ? String(field.initial??"") : field.type==="date" ? wibDateInput(existing) : String(existing);
 }
 if(!row&&resource==="expenses")values.date=wibDateInput();
 if(!row&&resource==="targets")values.periodKey=wibDateInput().slice(0,7);
 return values;
}
function validDay(value:string):boolean {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(value+"T00:00:00Z");return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value;
}
/** Payloads follow existing web/API contracts; server remains authoritative. */
export function managementPayload(resource: ManagementResource, values: FormValues, editing: boolean, actorRole: string): RecordRow {
 const payload:RecordRow={};
 for(const field of managementDefinitions[resource].fields){
  if((editing&&field.createOnly)||(!editing&&field.editOnly))continue;
  if(resource==="users"&&editing&&field.key==="email")continue;
  const value=field.type==="password" ? String(values[field.key]??"") : String(values[field.key]??"").trim();
  if(field.type==="boolean"){payload[field.key]=values[field.key]===true;continue;}
  if(field.type==="partner"){if(resource==="users")payload.partnerId=values.role==="PARTNER" ? value||null : null;continue;}
  if(field.type==="number"){
   if(!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value))||Number(value)<(field.min??0)||Number(value)>(field.max??2000000000))throw new Error(`${field.label}: isi angka bulat ${field.min??0}–${field.max??2000000000}.`);
   payload[field.key]=Number(value);continue;
  }
  if(field.type==="date"){
   if(!value&&!field.required){payload[field.key]=null;continue;}
   if(!validDay(value))throw new Error(`${field.label}: tanggal tidak valid.`);
   payload[field.key]=new Date(value+"T00:00:00+07:00").toISOString();continue;
  }
  if(field.type==="password"){
   if(!value&&editing)continue;
   if(value.length<6||value.length>200)throw new Error("Kata sandi minimal 6 dan maksimal 200 karakter.");
   payload.password=value;continue;
  }
  if(field.required&&value.length<(field.min??1))throw new Error(`${field.label}: minimal ${field.min??1} karakter.`);
  if(field.max&&value.length>field.max)throw new Error(`${field.label}: maksimal ${field.max} karakter.`);
  if(field.type==="email"&&value&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))throw new Error("Alamat email tidak valid.");
  if(field.key==="phone"&&value&&!/^[\d+()\-\s]{6,24}$/.test(value))throw new Error("Nomor telepon tidak valid.");
  if(field.type==="select"&&!field.options?.some(option=>option.value===value))throw new Error(`Pilih ${field.label.toLowerCase()} yang tersedia.`);
  payload[field.key]=field.type==="email"?value.toLowerCase():value;
 }
 if(resource==="services"){
  payload.code=String(payload.code||"").toUpperCase()||null;
  if(payload.code&&!/^[A-Z0-9-]{2,32}$/.test(payload.code))throw new Error("Kode layanan hanya boleh huruf, angka dan tanda hubung (2–32 karakter).");
 }
 if(resource==="targets"&&!editing){
  const type=String(payload.periodType),key=String(payload.periodKey);
  if(type==="DAILY"&&!validDay(key)||type==="MONTHLY"&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(key)||type==="YEARLY"&&!/^\d{4}$/.test(key))throw new Error("Format periode tidak sesuai pilihan harian/bulanan/tahunan.");
 }
 if(resource==="users"){
  if(payload.role==="OWNER"&&actorRole!=="OWNER")throw new Error("Hanya Owner yang dapat mengelola akun Owner.");
  if(payload.role==="PARTNER"&&!payload.partnerId)throw new Error("Pilih mitra untuk akun Partner.");
 }
 return payload;
}
export function managementDeleteBlock(resource: ManagementResource,row: RecordRow): string | null {
 if(!managementDefinitions[resource].remove)return "Data ini dinonaktifkan, bukan dihapus.";
 if(resource==="customers"&&Number(row.orderCount)>0)return "Pelanggan memiliki riwayat pesanan. Nonaktifkan lewat Ubah.";
 if(resource==="services"&&Number(row.orderItemCount)>0)return "Layanan sudah dipakai pada pesanan. Nonaktifkan lewat Ubah.";
 if(resource==="treatments"&&Number(row.usageCount)>0)return "Treatment sudah dipakai pada pesanan. Nonaktifkan lewat Ubah.";
 return null;
}
