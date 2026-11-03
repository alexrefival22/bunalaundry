import {beforeEach,expect,it,vi} from "vitest";
const m=vi.hoisted(()=>({user:vi.fn(),settings:vi.fn(),partner:vi.fn(),prices:vi.fn()}));
vi.mock("./api",()=>({ApiError:class extends Error{constructor(public status:number,message:string){super(message);}},handle:(fn:()=>unknown)=>fn(),ok:(data:unknown)=>({data}),requireApiUser:m.user}));
vi.mock("./db",()=>({prisma:{partner:{findUnique:m.partner},partnerServicePrice:{findMany:m.prices}}}));
vi.mock("./settings",()=>({getSettings:m.settings}));
import {GET} from "../app/api/mobile/catalog/route";
beforeEach(()=>{vi.clearAllMocks();m.user.mockResolvedValue({role:"OWNER"});m.settings.mockResolvedValue({taxRate:11,pickupFee:2000,deliveryFee:3000,whatsappFonnteToken:"must-never-leave-server",sessionSecret:"secret"});m.prices.mockResolvedValue([{serviceId:"s1",price:4500}]);m.partner.mockResolvedValue({id:"p1",name:"Hotel",code:"P1",status:"ACTIVE"});});
it("returns only safe checkout defaults and negotiated service prices",async()=>{
 const result=await GET(new Request("https://example.test/api/mobile/catalog?partnerId=p1")) as any;
 expect(m.user).toHaveBeenCalledWith("orders.create");
 expect(result.data).toEqual({partner:{id:"p1",name:"Hotel",code:"P1",status:"ACTIVE"},defaults:{taxRate:11,pickupFee:2000,deliveryFee:3000},prices:{s1:4500}});
 expect(JSON.stringify(result)).not.toContain("must-never");
});
it("rejects inactive partners before retrieving prices or settings",async()=>{
 m.partner.mockResolvedValue({id:"p1",status:"INACTIVE"});
 await expect(GET(new Request("https://example.test/api/mobile/catalog?partnerId=p1"))).rejects.toMatchObject({status:422});
 expect(m.settings).not.toHaveBeenCalled();expect(m.prices).not.toHaveBeenCalled();
});
it("requires authorization before any database or settings access",async()=>{
 m.user.mockRejectedValue(new Error("Unauthorized"));
 await expect(GET(new Request("https://example.test/api/mobile/catalog"))).rejects.toThrow("Unauthorized");
 expect(m.partner).not.toHaveBeenCalled();expect(m.settings).not.toHaveBeenCalled();
});
