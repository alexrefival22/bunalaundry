import React from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, TextInput, View } from "react-native";
import { colors as c } from "../theme";
import { Touch } from "./Touch";
export const confirmAction=(title:string, action:()=>void)=>Alert.alert("Konfirmasi",title,[{text:"Kembali",style:"cancel"},{text:"Lanjutkan",onPress:action}]);
export function Action({title,onPress,disabled=false,primary=false}:{title:string;onPress:()=>void;disabled?:boolean;primary?:boolean}){return <Touch accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[ui.button,primary&&ui.primary,disabled&&{opacity:0.4}]}><Text style={[ui.buttonText,primary&&{color:"white"}]}>{title}</Text></Touch>;}
export function Input({label,value,onChangeText,numeric=false,multiline=false,secure=false,disabled=false,maxLength}:{label:string;value:string;onChangeText:(v:string)=>void;numeric?:boolean;multiline?:boolean;secure?:boolean;disabled?:boolean;maxLength?:number}){return <View style={{gap:4}}><Text style={ui.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} editable={!disabled} maxLength={maxLength} autoCapitalize="none" keyboardType={numeric?"decimal-pad":"default"} multiline={multiline} secureTextEntry={secure} style={[ui.input,multiline&&{minHeight:72,textAlignVertical:"top"}]} /></View>;}
export function Panel({children}:{children:React.ReactNode}){return <View style={ui.panel}>{children}</View>;}
export function Feedback({error,busy}:{error?:string;busy?:boolean}){return <>{busy&&<ActivityIndicator color={c.primary} accessibilityLabel="Memproses"/>}{!!error&&<Text accessibilityRole="alert" style={ui.error}>{error}</Text>}</>;}
export const ui=StyleSheet.create({
 screen:{gap:10}, panel:{borderWidth:1,borderColor:c.border,borderRadius:12,padding:12,gap:8,backgroundColor:"white"},
 title:{fontSize:20,lineHeight:26,fontWeight:"700",color:c.text,letterSpacing:-0.5}, heading:{fontSize:16,lineHeight:22,fontWeight:"700",color:c.text},
 body:{fontSize:14,lineHeight:20,color:c.text}, muted:{fontSize:12,lineHeight:18,color:c.muted}, label:{fontSize:12,lineHeight:18,fontWeight:"600",color:c.text},
 input:{minHeight:48,borderWidth:1,borderColor:c.border,borderRadius:10,padding:10,fontSize:14,lineHeight:20,color:c.text,backgroundColor:"#F8FAFC"},
 button:{minHeight:48,paddingVertical:9,paddingHorizontal:12,borderWidth:1,borderColor:c.border,borderRadius:10,alignItems:"center",justifyContent:"center",backgroundColor:"white"},
 primary:{backgroundColor:c.primary,borderColor:c.primary},buttonText:{fontSize:14,lineHeight:20,fontWeight:"600",color:c.primary,textAlign:"center"},
 row:{paddingVertical:10,gap:4,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:c.border},actions:{flexDirection:"row",gap:6,flexWrap:"wrap"}, error:{color:c.error,fontSize:13,lineHeight:19}
});
