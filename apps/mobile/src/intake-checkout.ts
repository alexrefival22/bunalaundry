const aliases:Record<string,string>={KILOGRAM:"KG",KILO:"KG",PC:"PCS",PIECE:"PCS",PASANG:"PAIR",M:"METER"};
export function intakeCheckoutLine(row:{itemName:string;unit:string;quantity:number;categoryId:string|null;weightKg?:number|null},service?:{id:string;name:string;unit:string;price:number},prices:Record<string,number>={}){
 const unit=row.unit.trim().toUpperCase();
 return {serviceId:service?.id||"",serviceName:service?.name||row.itemName,serviceUnit:service?.unit||aliases[unit]||unit,quantity:row.quantity,unitPrice:service?prices[service.id]??service.price:0,categoryId:row.categoryId,weightKg:row.weightKg??null,note:row.itemName,treatments:[] as never[]};
}
