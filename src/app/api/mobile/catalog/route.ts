import {ApiError,handle,ok,requireApiUser} from "@/lib/api";
import {prisma} from "@/lib/db";
import {getSettings} from "@/lib/settings";
/** Checkout-safe defaults and partner prices; provider credentials never leave the server. */
export async function GET(request:Request){return handle(async()=>{
 await requireApiUser("orders.create");
 const id=new URL(request.url).searchParams.get("partnerId");
 const partner=id?await prisma.partner.findUnique({where:{id},select:{id:true,status:true,name:true,code:true}}):null;
 if(id&&(!partner||partner.status!=="ACTIVE"))throw new ApiError(422,"Mitra tidak ditemukan atau tidak aktif.");
 const [settings,prices]=await Promise.all([getSettings(),id?prisma.partnerServicePrice.findMany({where:{partnerId:id},select:{serviceId:true,price:true}}):Promise.resolve([])]);
 return ok({partner,defaults:{taxRate:settings.taxRate,pickupFee:settings.pickupFee,deliveryFee:settings.deliveryFee},prices:Object.fromEntries(prices.map(row=>[row.serviceId,row.price]))});
 });}
