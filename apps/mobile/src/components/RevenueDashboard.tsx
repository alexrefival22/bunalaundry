import React,{useCallback,useEffect,useRef,useState} from "react";
import {ActivityIndicator,StyleSheet,Text,View} from "react-native";
import Svg,{Path,Rect} from "react-native-svg";
import {request} from "../api";
import {type DashboardData,dayLabel,revenueChart} from "../dashboard";
import {can,ORDER_STATUS_LABELS,PAYMENT_METHODS} from "../domain";
import {colors as c,money} from "../theme";
import {Touch} from "./Touch";

type Props={name:string;user:{role:string;permissions:string[]};onNew:()=>void;onOrders:(filter?:string)=>void;onPartners?:()=>void;onReports?:()=>void};
function Metric({label,value,hint,onPress}:{label:string;value:string;hint?:string;onPress?:()=>void}){
  const content=<><Text style={s.caption}>{label}</Text><Text style={s.metricValue}>{value}</Text>{hint&&<Text style={s.hint}>{hint}</Text>}</>;
  return onPress?<Touch accessibilityRole="button" onPress={onPress} style={s.metric}>{content}</Touch>:<View style={s.metric}>{content}</View>;
}
function Detail({label,value,strong=false}:{label:string;value:string;strong?:boolean}){return <View style={s.detail}><Text style={[s.caption,{flex:1}]}>{label}</Text><Text style={[s.detailValue,strong&&{fontWeight:"700"}]}>{value}</Text></View>;}

export function RevenueDashboard({name,user,onNew,onOrders,onPartners,onReports}:Props){
  const [data,setData]=useState<DashboardData|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState("");
  const [expanded,setExpanded]=useState(false),[dailyPage,setDailyPage]=useState(0);
  const generation=useRef(0);
  const refresh=useCallback(async()=>{const current=++generation.current;setBusy(true);setError("");try{const value=await request<DashboardData>("/api/dashboard");if(current===generation.current)setData(value);}catch(reason){if(current===generation.current){setData(null);setError(reason instanceof Error?reason.message:"Ringkasan belum dapat dimuat.");}}finally{if(current===generation.current)setBusy(false);}},[]);
  useEffect(()=>{const invalidate=()=>{generation.current++;};const timer=setTimeout(()=>{void refresh();},0);return()=>{clearTimeout(timer);invalidate();};},[refresh]);
  if(!can(user.role,"dashboard.view"))return <Text style={s.caption}>Anda tidak memiliki akses dashboard.</Text>;
  if(!data)return <View style={s.panel}>{busy?<ActivityIndicator accessibilityLabel="Memuat ringkasan pendapatan" color={c.primary}/>:<><Text accessibilityRole="alert" style={s.error}>{error}</Text><Touch accessibilityRole="button" onPress={()=>void refresh()} style={s.action}><Text style={s.link}>Muat ulang ringkasan</Text></Touch></>}</View>;
  const {stats,report}=data,chart=report?revenueChart(report.daily):null;
  const daily=report?.daily.slice().reverse()||[],dailyPages=Math.max(1,Math.ceil(daily.length/7));
  return <>
    <View style={s.between}><View><Text style={s.greeting}>Halo, {name.split(" ")[0]}.</Text><Text style={s.caption}>{dayLabel(stats.today.dateKey)} · Kalender WIB</Text></View><Touch accessibilityRole="button" accessibilityLabel="Segarkan ringkasan pendapatan" disabled={busy} onPress={()=>void refresh()} style={s.refresh}><Text style={s.link}>{busy?"Memuat…":"↻ Segarkan"}</Text></Touch></View>
    {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    <View style={s.hero}>
      <Text style={s.eyebrow}>PENDAPATAN · {stats.month.monthKey}</Text>
      <Text style={s.heroLabel}>Pembayaran bulan ini</Text>
      <Text style={s.heroValue}>{money(stats.month.revenue)}</Text>
      <Text style={s.heroHint}>Uang diterima berdasarkan tanggal pembayaran, seperti dashboard web.</Text>
      <View style={s.heroFooter}><View style={{flex:1}}><Text style={s.heroHint}>Refund</Text><Text style={s.heroSmall}>{money(stats.month.refunds)}</Text></View><View style={{flex:1}}><Text style={s.heroHint}>Bersih setelah refund</Text><Text style={s.heroSmall}>{money(stats.month.revenue-stats.month.refunds)}</Text></View></View>
    </View>
    <View style={s.grid}>
      <Metric label="Pembayaran hari ini" value={money(stats.today.revenue)} hint={`Refund ${money(stats.today.refunds)}`} />
      <Metric label="Piutang berjalan" value={money(stats.outstanding.total)} hint={`${stats.outstanding.orders} pesanan belum lunas`} onPress={()=>onOrders("unpaid")} />
      <Metric label="Pesanan hari ini" value={String(stats.today.orders)} hint={`${stats.today.completed} selesai diserahkan`} onPress={()=>onOrders()} />
      <Metric label="Antrean aktif" value={String(stats.activeOrders)} hint={`${stats.readyCount} siap · ${stats.onHoldCount} ditahan`} onPress={()=>onOrders("active")} />
    </View>
    <View style={s.actions}>
      {can(user.role,"orders.create")&&<Touch accessibilityRole="button" onPress={onNew} style={s.primaryAction}><Text style={s.primaryText}>＋ Terima cucian</Text></Touch>}
      {can(user.role,"partner.ops")&&onPartners&&<Touch accessibilityRole="button" onPress={onPartners} style={s.action}><Text style={s.link}>Intake mitra ↗</Text></Touch>}
    </View>
    {report&&chart&&<View style={s.panel}>
      <Text style={s.heading}>Pendapatan bersih harian</Text>
      <Text style={s.hint}>{dayLabel(report.range.from)}–{dayLabel(report.range.to)} · pembayaran dikurangi refund</Text>
      {chart.empty?<Text style={[s.caption,{paddingVertical:18}]}>Pendapatan bersih periode ini 0. Buka rincian untuk melihat pembayaran dan refund.</Text>:<View accessible accessibilityLabel={`Grafik pendapatan bersih ${report.range.from} sampai ${report.range.to}. Rincian angka tersedia di bawah.`} style={{paddingTop:12}}><Svg width="100%" height={110} viewBox="0 -4 280 106"><Path d={`M0 ${chart.baseline}H280`} stroke={c.border}/>{chart.points.map(point=><Rect key={point.dateKey} x={point.x} y={point.y} width={point.width} height={point.height} rx={Math.min(2,point.height/2)} fill={point.net>=0?c.primary:"#C57B3A"}/>)}</Svg><View style={s.between}><Text style={s.hint}>{dayLabel(report.range.from)}</Text><Text style={s.hint}>{dayLabel(report.range.to)}</Text></View></View>}
      <Touch accessibilityRole="button" accessibilityState={{expanded}} onPress={()=>setExpanded(!expanded)} style={s.action}><Text style={s.link}>{expanded?"Tutup rincian pendapatan ⌃":"Lihat rincian pendapatan ⌄"}</Text></Touch>
      {expanded&&<>
        <Detail label="Pembayaran diterima" value={money(report.kpi.revenue)}/><Detail label="Refund" value={money(report.kpi.refunds)}/><Detail label="Pendapatan bersih" value={money(report.kpi.netRevenue)} strong/><Detail label="Pengeluaran" value={money(report.kpi.expenses)}/><Detail label="Laba (bersih − pengeluaran)" value={money(report.kpi.profit)} strong/><Detail label="Transaksi pembayaran" value={String(report.kpi.paymentsCount)}/>
        <Text style={s.subheading}>Metode pembayaran</Text>
        {report.byPaymentMethod.length?report.byPaymentMethod.map(row=><Detail key={row.method} label={`${PAYMENT_METHODS.find(m=>m.value===row.method)?.label||row.method} · ${row.count} transaksi`} value={money(row.amount)}/>):<Text style={s.hint}>Belum ada pembayaran.</Text>}
        <Text style={s.subheading}>Rincian harian</Text>
        {daily.slice(dailyPage*7,dailyPage*7+7).map(day=><View key={day.dateKey} style={s.daily}><View style={{flex:1}}><Text style={s.detailValue}>{dayLabel(day.dateKey)}</Text><Text style={s.hint}>Masuk {money(day.revenue)} · Refund {money(day.refunds)}</Text></View><Text style={s.detailValue}>{money(day.revenue-day.refunds)}</Text></View>)}
        <View style={s.between}><Touch accessibilityRole="button" disabled={dailyPage===0} onPress={()=>setDailyPage(dailyPage-1)} style={s.action}><Text style={[s.link,dailyPage===0&&s.disabled]}>‹ Sebelumnya</Text></Touch><Text style={s.hint}>{dailyPage+1}/{dailyPages}</Text><Touch accessibilityRole="button" disabled={dailyPage>=dailyPages-1} onPress={()=>setDailyPage(dailyPage+1)} style={s.action}><Text style={[s.link,dailyPage>=dailyPages-1&&s.disabled]}>Berikutnya ›</Text></Touch></View>
        {onReports&&can(user.role,"reports.view")&&<Touch accessibilityRole="button" onPress={onReports} style={s.action}><Text style={s.link}>Buka laporan lengkap ↗</Text></Touch>}
      </>}
    </View>}
    <View style={s.panel}><Text style={s.heading}>Rincian operasional</Text><Detail label="Pesanan bulan ini" value={String(stats.month.orders)}/><Detail label="Piutang retail" value={money(stats.outstanding.retail)}/><Detail label="Piutang mitra" value={money(stats.outstanding.partner)}/><Detail label="Mitra aktif" value={`${stats.partner.active}/${stats.partner.total}`}/><Detail label="Pelanggan" value={`${stats.customers.total} (+${stats.customers.newThisMonth} bulan ini)`}/>
      {stats.pipeline.filter(row=>row.count>0).map(row=><Detail key={row.status} label={ORDER_STATUS_LABELS[row.status as keyof typeof ORDER_STATUS_LABELS]||row.status} value={String(row.count)}/>)}
      {stats.onHoldCount>0&&<Text style={s.warning}>{stats.onHoldCount} pesanan ditahan. Periksa catatan dan tindak lanjuti.</Text>}
    </View>
  </>;
}
const s=StyleSheet.create({
  between:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap"},greeting:{fontSize:20,fontWeight:"700",letterSpacing:-0.6,color:c.text},caption:{fontSize:12,lineHeight:18,color:c.muted},hint:{fontSize:11,lineHeight:17,color:c.muted},refresh:{minHeight:48,justifyContent:"center",paddingHorizontal:4},link:{fontSize:13,fontWeight:"600",color:c.primary},error:{fontSize:13,lineHeight:19,color:c.error},
  hero:{padding:18,borderRadius:18,backgroundColor:c.text,gap:7},eyebrow:{fontSize:10,letterSpacing:1.3,fontWeight:"700",color:"#A6BCFD"},heroLabel:{fontSize:15,color:"white",fontWeight:"500"},heroValue:{fontSize:31,lineHeight:39,fontWeight:"800",letterSpacing:-1,color:"white"},heroHint:{fontSize:11,lineHeight:17,color:"#BBC7DD"},heroFooter:{borderTopWidth:1,borderColor:"#35415A",paddingTop:12,marginTop:5,flexDirection:"row",gap:12},heroSmall:{fontSize:14,fontWeight:"700",color:"white",marginTop:2},grid:{flexDirection:"row",flexWrap:"wrap",gap:8},metric:{flexGrow:1,flexBasis:"46%",paddingVertical:10,paddingHorizontal:11,borderWidth:1,borderColor:c.border,borderRadius:12,gap:4,minHeight:78},metricValue:{fontSize:17,fontWeight:"700",letterSpacing:-0.4,color:c.text},actions:{flexDirection:"row",flexWrap:"wrap",gap:8},primaryAction:{minHeight:48,flexGrow:1,alignItems:"center",justifyContent:"center",paddingHorizontal:12,borderRadius:11,backgroundColor:c.primary},primaryText:{fontSize:14,fontWeight:"700",color:"white"},action:{minHeight:48,alignItems:"center",justifyContent:"center",paddingHorizontal:8},panel:{padding:13,gap:6,borderWidth:1,borderColor:c.border,borderRadius:14,backgroundColor:"white"},heading:{fontSize:15,fontWeight:"700",color:c.text},subheading:{fontSize:13,fontWeight:"700",color:c.text,marginTop:10,marginBottom:3},detail:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:12,paddingVertical:6,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:c.border},detailValue:{fontSize:12,lineHeight:19,color:c.text,fontWeight:"500"},daily:{flexDirection:"row",gap:8,alignItems:"center",paddingVertical:8,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:c.border},warning:{color:"#9B5A20",fontSize:12,lineHeight:18,marginTop:8},disabled:{color:c.muted,opacity:0.4},
});
