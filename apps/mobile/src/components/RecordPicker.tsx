import React,{useEffect,useState} from "react";
import {Text,View} from "react-native";
import {request} from "../api";
import {Action,Feedback,Input,ui} from "./CompactUI";
export function RecordPicker({endpoint,label,value,onSelect,disabled=false,extra=""}:{endpoint:string;label:string;value:any;onSelect:(row:any)=>void;disabled?:boolean;extra?:string}){
 const [open,setOpen]=useState(false),[q,setQ]=useState(""),[page,setPage]=useState(1);
 const [result,setResult]=useState<{key:string;rows:any[];pages:number;error?:string}>({key:"",rows:[],pages:1});
 const key=JSON.stringify([endpoint,q,page,extra]);
 useEffect(()=>{if(!open)return;let active=true;const timer=setTimeout(()=>{void request(`${endpoint}?pageSize=5&page=${page}&q=${encodeURIComponent(q)}${extra}`).then(data=>{if(active)setResult({key,rows:data.rows||[],pages:data.pageCount||Math.max(1,Math.ceil((data.total||0)/5))});}).catch(e=>{if(active)setResult({key,rows:[],pages:1,error:e.message});});},250);return()=>{active=false;clearTimeout(timer);};},[open,key,endpoint,page,q,extra]);
 return <View style={{gap:6}}><Text style={ui.label}>{label}</Text><Action title={value?`${value.name || value.orderNo} · ${open?"Tutup":"Ganti"}`:open?"Tutup pilihan":`Pilih ${label.toLowerCase()}`} disabled={disabled} onPress={()=>setOpen(!open)}/>{open&&<View style={{gap:6}}>
 <Input label={`Cari ${label.toLowerCase()}`} value={q} onChangeText={text=>{setQ(text);setPage(1);}}/>
 <Feedback busy={result.key!==key} error={result.key===key?result.error:undefined}/>
 {result.key===key&&result.rows.map(row=><Action key={row.id} title={`${row.name || row.orderNo}${row.code?` · ${row.code}`:""}`} disabled={disabled} onPress={()=>{onSelect(row);setOpen(false);}}/>)}
 {result.key===key&&result.rows.length===0&&!result.error&&<Text style={ui.muted}>Tidak ada hasil.</Text>}
 <View style={ui.actions}><Action title="‹" disabled={page<=1||result.key!==key} onPress={()=>setPage(page-1)}/><Text style={ui.muted}>{page} / {result.pages}</Text><Action title="›" disabled={page>=result.pages||result.key!==key} onPress={()=>setPage(page+1)}/></View></View>}</View>;
}
