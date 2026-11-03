export type DashboardData = {
  stats: {
    today: {dateKey:string;orders:number;completed:number;revenue:number;refunds:number};
    month: {monthKey:string;orders:number;revenue:number;refunds:number};
    activeOrders:number;readyCount:number;onHoldCount:number;
    pipeline:{status:string;count:number}[];
    outstanding:{total:number;retail:number;partner:number;orders:number};
    partner:{active:number;total:number};customers:{total:number;newThisMonth:number};
  };
  report: null | {
    range:{from:string;to:string;days:number};
    kpi:{revenue:number;refunds:number;netRevenue:number;expenses:number;profit:number;orders:number;completedOrders:number;activeOrders:number;cancelledOrders:number;averageOrderValue:number;newCustomers:number;paymentsCount:number;partnerRevenue:number;retailRevenue:number};
    daily:{dateKey:string;revenue:number;refunds:number;orders:number}[];
    byPaymentMethod:{method:string;amount:number;count:number}[];
    byService:{name:string;quantity:number;revenue:number;share:number}[];
    byPartner:{partnerId:string|null;name:string;orders:number;revenue:number;outstanding:number}[];
    byStatus:{status:string;label:string;count:number}[];
  };
};

/** Preserve negative net revenue when refunds exceed received payments. */
export function revenueChart(daily: {dateKey:string;revenue:number;refunds:number;orders:number}[], width=280, height=96) {
  const points=daily.map(row=>({...row,net:row.revenue-row.refunds}));
  const max=Math.max(0,...points.map(p=>p.net)), min=Math.min(0,...points.map(p=>p.net));
  const span=max-min||1, baseline=max/span*height, slot=width/Math.max(1,points.length);
  return {baseline, empty:points.every(p=>p.net===0), points:points.map((p,i)=>({...p,x:i*slot+slot*0.15,y:p.net>=0?baseline-p.net/span*height:baseline,width:slot*0.7,height:Math.abs(p.net)/span*height}))};
}
export function dayLabel(key:string){const [year,month,day]=key.split("-");return year&&month&&day?`${day}/${month}`:key;}
