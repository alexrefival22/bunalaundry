import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, TextInput, View } from "react-native";
import { ApiRejection, request, writeOnce } from "../api";
import { ROLE_LABELS } from "../domain";
import { colors as c, money } from "../theme";
import { Dropdown, NotificationToggle } from "../components/FormControls";
import { Touch } from "../components/Touch";
import { managementAccess, managementDefaults, managementDefinitions, managementDeleteBlock, managementPayload, managementResource, wibDateInput, type FormValues, type ManagementResource, type ManagementUser, type RecordRow } from "../management";

type Props = { resource: string; user: ManagementUser; onOpenOrder?: (id:string)=>void; onChanged?: ()=>void };
type PageResult = { rows: RecordRow[]; total?: number; pageSize?: number; pageCount?: number };
export function ManagementScreen(props: Props) {
 const resource=managementResource(props.resource);
 return resource ? <ManagementBody key={resource} {...props} resource={resource}/> : <Text style={s.error}>Menu tidak tersedia.</Text>;
}
function Action({label,onPress,disabled=false,primary=false,danger=false}:{label:string;onPress:()=>void;disabled?:boolean;primary?:boolean;danger?:boolean}) {
 return <Touch accessibilityRole="button" accessibilityState={{disabled}} accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[s.action,primary&&s.primary,disabled&&{opacity:0.45}]}>
  <Text style={[s.actionText,primary&&{color:"white"},danger&&{color:c.error}]}>{label}</Text>
 </Touch>;
}
function Summary({resource,row}:{resource:ManagementResource;row:RecordRow}) {
 if(resource==="customers")return <Text style={s.meta}>{row.orderCount||0} pesanan · Belanja {money(row.totalSpent||0)} · Sisa {money(row.dueAmount||0)}</Text>;
 if(resource==="partners")return <Text style={s.meta}>{row.orderCount||0} pesanan · Piutang {money(row.outstanding||0)}</Text>;
 if(resource==="targets")return <Text style={s.meta}>Realisasi {money(row.achieved||0)} · {Math.round(row.achievement||0)}% · Sisa {money(row.remaining||0)}</Text>;
 if(resource==="services"||resource==="treatments")return <Text style={s.meta}>{money(row.price)}{row.unit?` / ${row.unit}`:""}{row.estimatedHours?` · ${row.estimatedHours} jam`:""}</Text>;
 if(resource==="expenses")return <Text style={s.meta}>{money(row.amount)} · {wibDateInput(row.date)}</Text>;
 if(resource==="users")return <Text style={s.meta}>{(ROLE_LABELS as Record<string,string>)[row.role]||row.role} · {row.email}</Text>;
 return null;
}
function titleFor(resource:ManagementResource,row:RecordRow):string {
 return resource==="targets"?`${row.periodKey} · ${money(row.amount)}`:row.name||row.description||"Data";
}
function ManagementBody({resource,user,onChanged}:Omit<Props,"resource">&{resource:ManagementResource}) {
 const definition=managementDefinitions[resource],access=managementAccess(resource,user);
 const [rows,setRows]=useState<RecordRow[]>([]),[page,setPage]=useState(1),[pages,setPages]=useState(1),[q,setQ]=useState(""),[filter,setFilter]=useState(""),[month,setMonth]=useState("");
 const [loading,setLoading]=useState(true),[error,setError]=useState(""),[reload,setReload]=useState(0),[loaded,setLoaded]=useState("");
 const [viewing,setViewing]=useState<RecordRow|null>(null),[editing,setEditing]=useState<RecordRow|null|undefined>(undefined),[mutating,setMutating]=useState(false),[uncertain,setUncertain]=useState(false);
 const gate=useRef(false);
 const key=JSON.stringify([page,q,filter,month,reload]),pending=loading||loaded!==key;
 useEffect(()=>{
  if(!access.view)return;
  let active=true;
  const timer=setTimeout(()=>{
   setLoading(true);setError("");
   const query=`page=${page}&pageSize=10&q=${encodeURIComponent(q.trim())}`;
   const extra=resource==="targets"?`&periodType=${filter}`:resource==="expenses"?`&month=${encodeURIComponent(month)}`:`&status=${filter}`;
   void request<PageResult>(`/api/${resource}?${query}${extra}`).then(data=>{
    if(!active)return;setRows(data.rows||[]);setPages(data.pageCount||Math.max(1,Math.ceil((data.total||0)/(data.pageSize||10))));
   }).catch((reason:unknown)=>{if(active)setError(reason instanceof Error?reason.message:"Data belum dapat dimuat.");}).finally(()=>{if(active){setLoading(false);setLoaded(key);}});
  },250);
  return()=>{active=false;clearTimeout(timer);};
 },[resource,page,q,filter,month,reload,key,access.view]);
 const refresh=()=>{setReload(value=>value+1);onChanged?.();};
 async function remove(row:RecordRow) {
  if(gate.current||!access.remove||uncertain)return;
  const blocked=managementDeleteBlock(resource,row);if(blocked){setError(blocked);return;}
  gate.current=true;setMutating(true);setError("");
  try{await request(`/api/${resource}/${encodeURIComponent(row.id)}`,"DELETE",{});setViewing(null);refresh();}
  catch(reason){const rejection=reason instanceof ApiRejection&&reason.status>=400&&reason.status<500&&reason.status!==408;setUncertain(!rejection);setError(reason instanceof Error?reason.message:"Hasil penghapusan belum dapat dipastikan. Periksa daftar sebelum mengulang.");}
  finally{gate.current=false;setMutating(false);}
 }
 if(!access.view)return <Text style={s.error}>Anda tidak memiliki akses ke menu ini.</Text>;
 if(editing!==undefined)return <ManagementForm key={editing?.id||"new"} resource={resource} user={user} row={editing} onCancel={()=>{setEditing(undefined);setViewing(null);refresh();}} onSaved={()=>{setEditing(undefined);setViewing(null);refresh();}}/>;
 if(viewing)return <View style={s.container}>
  <Action label="‹ Kembali ke daftar" disabled={mutating} onPress={()=>{setViewing(null);setError("");if(uncertain){setUncertain(false);refresh();}}}/>
  <Text style={s.title}>{titleFor(resource,viewing)}</Text><Summary resource={resource} row={viewing}/>
  {definition.fields.filter(field=>field.type!=="password").map(field=>{
   const value=viewing[field.key];
   if(value===undefined||value===null||value==="")return null;
   const formatted=field.type==="boolean"?(value?"Aktif":"Nonaktif"):field.type==="date"?wibDateInput(value):field.type==="select"?field.options?.find(option=>option.value===value)?.label||value:field.type==="partner"?viewing.partnerName||value:String(value);
   return <View key={field.key} style={s.detail}><Text style={s.caption}>{field.label}</Text><Text selectable style={s.value}>{formatted}</Text></View>;
  })}
  {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  {uncertain&&<Text style={s.note}>Hasil belum pasti. Segarkan daftar dan periksa data sebelum melakukan tindakan lain.</Text>}
  <View style={s.actions}>
   {access.edit&&<Action label="Ubah" primary disabled={mutating||uncertain||(resource==="users"&&viewing.role==="OWNER"&&user.role!=="OWNER")} onPress={()=>setEditing(viewing)}/>}
   {access.remove&&<Action label="Hapus" danger disabled={mutating||uncertain||!!managementDeleteBlock(resource,viewing)} onPress={()=>Alert.alert("Hapus data",`Hapus ${titleFor(resource,viewing)}? Riwayat yang masih dipakai akan dilindungi server.`,[{text:"Batal",style:"cancel"},{text:"Hapus",style:"destructive",onPress:()=>void remove(viewing)}])}/>}
  </View>
  {!!managementDeleteBlock(resource,viewing)&&<Text style={s.note}>{managementDeleteBlock(resource,viewing)}</Text>}
  {!!definition.help&&<Text style={s.note}>{definition.help}</Text>}
  {resource==="users"&&viewing.role==="OWNER"&&user.role!=="OWNER"&&<Text style={s.note}>Hanya Owner yang dapat mengubah akun Owner.</Text>}
 </View>;
 return <View style={s.container}>
  <View style={s.heading}><Text style={s.title}>{definition.title}</Text>{access.create&&<Action primary label={`+ Tambah ${definition.singular}`} onPress={()=>setEditing(null)}/>}</View>
  {resource==="services"&&<Text style={s.note}>Harga katalog dipakai saat membuat pesanan. Treatment tersedia melalui pilihan Treatment di Menu.</Text>}
  {resource!=="targets"&&<TextInput accessibilityLabel={`Cari ${definition.singular}`} placeholder={`Cari ${definition.singular}`} placeholderTextColor={c.muted} style={s.input} value={q} onChangeText={value=>{setQ(value);setPage(1);}} autoCapitalize="none"/>}
  {resource==="targets"?<Dropdown label="Periode target" value={filter} options={[{value:"",label:"Semua periode"},{value:"DAILY",label:"Harian"},{value:"MONTHLY",label:"Bulanan"},{value:"YEARLY",label:"Tahunan"}]} onChange={value=>{setFilter(value);setPage(1);}}/>:resource==="expenses"?<TextInput style={s.input} accessibilityLabel="Bulan pengeluaran YYYY-MM" placeholder="Bulan YYYY-MM (kosong = semua)" placeholderTextColor={c.muted} value={month} maxLength={7} onChangeText={value=>{setMonth(value);setPage(1);}}/>:<Dropdown label="Status data" value={filter} options={[{value:"",label:"Semua"},{value:resource==="partners"?"ACTIVE":"active",label:"Aktif"},{value:resource==="partners"?"INACTIVE":"inactive",label:"Nonaktif"}]} onChange={value=>{setFilter(value);setPage(1);}}/>}
  {pending&&<ActivityIndicator accessibilityLabel="Memuat data" color={c.primary}/>}
  {!pending&&!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  {!pending&&!error&&rows.length===0&&<Text style={s.note}>Belum ada data yang sesuai pencarian.</Text>}
  {!pending&&!error&&rows.map(row=><Touch accessibilityRole="button" accessibilityLabel={`Rincian ${titleFor(resource,row)}`} key={row.id} onPress={()=>{setViewing(row);setError("");setUncertain(false);}} style={s.row}>
   <View style={{flex:1,gap:3}}><Text style={s.name}>{titleFor(resource,row)}</Text><Summary resource={resource} row={row}/>{(row.phone||row.code)&&<Text style={s.meta}>{[row.code,row.phone].filter(Boolean).join(" · ")}</Text>}</View>
   <Text style={s.badge}>{row.active===false||row.status==="INACTIVE"?"Nonaktif":"›"}</Text>
  </Touch>)}
  <View style={s.pagination}><Action label="‹ Sebelumnya" disabled={pending||page<=1} onPress={()=>setPage(page-1)}/><Text style={s.meta}>{page} / {pages}</Text><Action label="Berikutnya ›" disabled={pending||page>=pages} onPress={()=>setPage(page+1)}/></View>
  <Action label="Segarkan" onPress={refresh}/>
 </View>;
}

function ManagementForm({resource,user,row,onCancel,onSaved}:{resource:ManagementResource;user:ManagementUser;row:RecordRow|null;onCancel:()=>void;onSaved:()=>void}) {
 const definition=managementDefinitions[resource],editing=!!row;
 const [values,setValues]=useState<FormValues>(()=>managementDefaults(resource,row||undefined)),[busy,setBusy]=useState(false),[error,setError]=useState(""),[uncertain,setUncertain]=useState(false);
 const guard=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const set=(key:string,value:string|boolean)=>setValues(current=>({...current,[key]:value}));
 async function save(){
  if(guard.current||uncertain)return;
  let payload:RecordRow;try{payload=managementPayload(resource,values,editing,user.role);}catch(reason){setError((reason as Error).message);return;}
  guard.current=true;setBusy(true);setError("");
  try{
   const url=`/api/${resource}${editing?`/${encodeURIComponent(row!.id)}`:""}`;
   if(resource==="expenses"&&!editing)await writeOnce(url,payload);else await request(url,editing?"PATCH":"POST",payload);
   if(mounted.current)onSaved();
  }catch(reason){if(mounted.current){setError(reason instanceof Error?reason.message:"Penyimpanan belum berhasil.");setUncertain(!(reason instanceof ApiRejection&&reason.status>=400&&reason.status<500&&reason.status!==408));}}
  finally{guard.current=false;if(mounted.current)setBusy(false);}
 }
 return <View style={s.container}>
  <Text style={s.title}>{editing?"Ubah":"Tambah"} {definition.singular}</Text>
  {resource==="users"&&editing&&<Text style={s.note}>Email login tidak dapat diubah. Kosongkan kata sandi untuk mempertahankan kata sandi lama.</Text>}
  {definition.fields.filter(field=>!(editing&&field.createOnly)&&!(!editing&&field.editOnly)&&!(field.type==="partner"&&values.role!=="PARTNER")).map(field=>{
   const locked=busy||uncertain||(editing&&resource==="users"&&field.key==="email");
   if(field.type==="boolean")return <NotificationToggle key={field.key} value={values[field.key]===true} onChange={value=>set(field.key,value)} label={field.label} disabled={locked}/>;
   if(field.type==="partner")return <PartnerChoice key={field.key} value={String(values[field.key]||"")} initialLabel={row?.partnerName||""} disabled={locked} onChange={value=>set(field.key,value)}/>;
   if(field.type==="select")return <Dropdown key={field.key} label={field.label} value={String(values[field.key]||"")} disabled={locked} options={(field.key==="role"&&user.role!=="OWNER"?field.options?.filter(option=>option.value!=="OWNER"):field.options)||[]} onChange={value=>{set(field.key,value);if(field.key==="periodType")set("periodKey",value==="YEARLY"?wibDateInput().slice(0,4):value==="DAILY"?wibDateInput():wibDateInput().slice(0,7));}}/>;
   return <View style={{gap:5}} key={field.key}><Text style={s.caption}>{field.label}{field.required?" *":""}</Text><TextInput accessibilityLabel={field.label} style={[s.input,field.type==="multiline"&&s.multiline]} value={String(values[field.key]||"")} onChangeText={value=>set(field.key,value)} editable={!locked} maxLength={field.type==="number"?12:field.max} secureTextEntry={field.type==="password"} multiline={field.type==="multiline"} keyboardType={field.type==="number"?"number-pad":field.type==="email"?"email-address":field.key==="phone"?"phone-pad":"default"} autoCapitalize={field.type==="email"||field.type==="password"?"none":"sentences"} autoCorrect={field.type!=="password"&&field.type!=="email"}/></View>;
  })}
  {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  {uncertain&&<Text style={s.note}>Hasil penyimpanan belum pasti. Periksa daftar sebelum mengulang; data tidak dikirim ulang otomatis.</Text>}
  {busy&&<ActivityIndicator color={c.primary}/>}
  <View style={s.actions}><Action label={uncertain?"Periksa daftar":"Batal"} disabled={busy} onPress={onCancel}/><Action label="Simpan" primary disabled={busy||uncertain} onPress={()=>Alert.alert("Konfirmasi",`${editing?"Simpan perubahan":"Tambah"} ${definition.singular}?`,[{text:"Batal",style:"cancel"},{text:"Simpan",onPress:()=>void save()}])}/></View>
 </View>;
}

export function PartnerChoice({value,initialLabel,disabled,onChange}:{value:string;initialLabel:string;disabled:boolean;onChange:(value:string)=>void}) {
 const [open,setOpen]=useState(!value),[q,setQ]=useState(""),[page,setPage]=useState(1),[rows,setRows]=useState<RecordRow[]>([]),[pages,setPages]=useState(1),[label,setLabel]=useState(initialLabel),[error,setError]=useState(""),[loaded,setLoaded]=useState(""),[reload,setReload]=useState(0);
 const key=JSON.stringify([q,page,reload]),pending=loaded!==key;
 useEffect(()=>{
  if(!open)return;let active=true;
  const timer=setTimeout(()=>{void request<PageResult>(`/api/partners?status=ACTIVE&pageSize=5&page=${page}&q=${encodeURIComponent(q)}`).then(data=>{if(active){setRows(data.rows||[]);setPages(data.pageCount||Math.max(1,Math.ceil((data.total||0)/5)));setError("");}}).catch((reason:unknown)=>{if(active)setError(reason instanceof Error?reason.message:"Mitra belum dapat dimuat.");}).finally(()=>{if(active)setLoaded(key);});},250);
  return()=>{active=false;clearTimeout(timer);};
 },[open,q,page,key,reload]);
 return <View style={s.related}>
  <Text style={s.caption}>Mitra terkait</Text>{!!value&&<Text style={s.value}>{label||value}</Text>}
  <Action label={open?"Tutup pilihan mitra":"Pilih / ganti mitra"} disabled={disabled} onPress={()=>setOpen(!open)}/>
  {open&&!pending&&!!error&&<Action label="Muat ulang pilihan mitra" disabled={disabled} onPress={()=>setReload(value=>value+1)}/>}
  {open&&<><TextInput style={s.input} accessibilityLabel="Cari mitra terkait" placeholder="Cari mitra" value={q} onChangeText={text=>{setQ(text);setPage(1);}} editable={!disabled}/>{pending?<ActivityIndicator color={c.primary}/>:error?<Text style={s.error}>{error}</Text>:rows.length===0?<Text style={s.note}>Mitra aktif tidak ditemukan.</Text>:rows.map(partner=><Action key={partner.id} label={partner.name} disabled={disabled} onPress={()=>{onChange(partner.id);setLabel(partner.name);setOpen(false);}}/>)}<View style={s.pagination}><Action label="‹ Mitra sebelumnya" disabled={disabled||pending||page<=1} onPress={()=>setPage(page-1)}/><Text style={s.meta}>{page}/{pages}</Text><Action label="Mitra berikutnya ›" disabled={disabled||pending||page>=pages} onPress={()=>setPage(page+1)}/></View></>}
 </View>;
}

const s=StyleSheet.create({
 container:{gap:12},heading:{gap:8},title:{fontSize:20,fontWeight:"700",color:c.text,letterSpacing:-0.5},name:{fontSize:14,fontWeight:"600",color:c.text},meta:{fontSize:12,color:c.muted,lineHeight:18},note:{fontSize:12,color:c.muted,lineHeight:19},error:{fontSize:14,color:c.error,lineHeight:21},caption:{fontSize:12,color:c.muted,fontWeight:"600"},value:{fontSize:14,color:c.text,lineHeight:22},detail:{gap:3,paddingVertical:7,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:c.border},row:{minHeight:56,paddingVertical:10,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:c.border,flexDirection:"row",alignItems:"center",gap:12},badge:{fontSize:14,color:c.muted},input:{minHeight:48,borderWidth:1,borderColor:c.border,borderRadius:10,paddingHorizontal:12,paddingVertical:10,fontSize:14,color:c.text,backgroundColor:"#F7F9FB"},multiline:{minHeight:72,textAlignVertical:"top"},action:{minHeight:48,paddingHorizontal:12,paddingVertical:10,alignItems:"center",justifyContent:"center",borderWidth:1,borderColor:c.border,borderRadius:10},primary:{backgroundColor:c.primary,borderColor:c.primary},actionText:{fontSize:14,fontWeight:"600",color:c.primary},actions:{flexDirection:"row",flexWrap:"wrap",gap:8},pagination:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:6},related:{gap:8,padding:10,borderWidth:1,borderColor:c.border,borderRadius:10},
});
