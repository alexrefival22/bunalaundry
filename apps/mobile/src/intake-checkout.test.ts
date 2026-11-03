import {expect,it} from "vitest";
import {intakeCheckoutLine} from "./intake-checkout";
it("preserves intake count, category and separately measured weight with partner catalog price",()=>{
 expect(intakeCheckoutLine({itemName:"Sprei",unit:"pcs",quantity:12,categoryId:"linen",weightKg:3.5},{id:"s1",name:"Sprei",unit:"PCS",price:5000},{s1:4500})).toMatchObject({serviceId:"s1",quantity:12,weightKg:3.5,categoryId:"linen",unitPrice:4500,serviceUnit:"PCS"});
});
it("keeps unmatched intake identifiable for manual service selection",()=>{
 expect(intakeCheckoutLine({itemName:"Kain hotel",unit:"pasang",quantity:4,categoryId:null})).toMatchObject({serviceId:"",serviceName:"Kain hotel",serviceUnit:"PAIR",quantity:4,weightKg:null});
});
