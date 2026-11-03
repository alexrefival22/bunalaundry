import { describe,expect,it } from "vitest";
import { managementAccess,managementDefaults,managementDeleteBlock,managementPayload,managementResource,wibDateInput } from "./management";
describe("mobile management API contracts",()=>{
 it("does not expose write actions when the server gives read-only permissions",()=>{
  expect(managementAccess("partners",{role:"OPERATOR",permissions:["partners.view"]})).toEqual({view:true,create:false,edit:false,remove:false});
  expect(managementAccess("partners",{role:"OWNER",permissions:["partners.view","partners.manage"]})).toEqual({view:true,create:true,edit:true,remove:false});
  expect(managementAccess("expenses",{role:"OWNER",permissions:["expenses.manage"]}).edit).toBe(false);
 });
 it("protects transaction history instead of offering destructive customer/service removal",()=>{
  expect(managementDeleteBlock("customers",{orderCount:1})).toContain("Nonaktifkan");
  expect(managementDeleteBlock("services",{orderItemCount:2})).toContain("Nonaktifkan");
  expect(managementDeleteBlock("treatments",{usageCount:2})).toContain("Nonaktifkan");
  expect(managementDeleteBlock("customers",{orderCount:0})).toBeNull();
 });
 it("sends integer service prices and rejects a decimal rather than silently rounding",()=>{
  const values={...managementDefaults("services"),name:"Cuci",price:"7500",code:"cuci-kg"};
  expect(managementPayload("services",values,false,"OWNER")).toMatchObject({name:"Cuci",price:7500,code:"CUCI-KG",unit:"KG",active:true});
  expect(()=>managementPayload("services",{...values,price:"7.5"},false,"OWNER")).toThrow("angka bulat");
 });
 it("keeps Indonesian dates intact through ISO transport",()=>{
  const values={...managementDefaults("partners"),name:"Hotel Uji",startDate:"2026-11-03"};
  const payload=managementPayload("partners",values,false,"OWNER");
  expect(payload.startDate).toBe("2026-11-02T17:00:00.000Z");
  expect(wibDateInput(payload.startDate)).toBe("2026-11-03");
  expect(()=>managementPayload("partners",{...values,startDate:"2026-02-30"},false,"OWNER")).toThrow("tanggal tidak valid");
 });
 it("does not mutate user email or retain an unchanged password during edits",()=>{
  const values={...managementDefaults("users"),name:"Kasir",email:"old@example.test",password:"",role:"CASHIER",partnerId:"old-partner"};
  const payload=managementPayload("users",values,true,"ADMIN");
  expect(payload).not.toHaveProperty("email");expect(payload).not.toHaveProperty("password");expect(payload.partnerId).toBeNull();
  expect(()=>managementPayload("users",{...values,role:"OWNER"},true,"ADMIN")).toThrow("Hanya Owner");
  expect(()=>managementPayload("users",{...values,role:"PARTNER",partnerId:""},true,"OWNER")).toThrow("Pilih mitra");
 });
 it("preserves immutable target periods on edit and checks period precision on creation",()=>{
  const values={...managementDefaults("targets"),periodType:"MONTHLY",periodKey:"2026-13",amount:"500000",note:"Uji"};
  expect(()=>managementPayload("targets",values,false,"OWNER")).toThrow("Format periode");
  expect(managementPayload("targets",values,true,"OWNER")).toEqual({amount:500000,note:"Uji"});
 });
 it("allows only known resource paths",()=>{
  expect(managementResource("/api/services")).toBe("services");
  expect(managementResource("https://example.test")).toBeNull();
  expect(managementResource("/api/auth")).toBeNull();
 });
});
