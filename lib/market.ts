export const companies=[
 {symbol:'PRSM',name:'Prism Circuitry',sector:'Technology',base:34250,color:'#5de7b5'},
 {symbol:'LUMA',name:'Luma Energy',sector:'Energy',base:18640,color:'#eec16a'},
 {symbol:'NOVA',name:'Nova Mobility',sector:'Automobile',base:26880,color:'#869efc'},
 {symbol:'KORA',name:'Kora Bank',sector:'Banking',base:15400,color:'#aa98ec'},
 {symbol:'FERN',name:'Fern Healthcare',sector:'Healthcare',base:31945,color:'#8bd4ac'},
 {symbol:'ARCH',name:'Arch Infrastructure',sector:'Infrastructure',base:21356,color:'#ef9f7f'},
 {symbol:'MILO',name:'Milo Consumer',sector:'Consumer goods',base:12690,color:'#ef9bc0'},
 {symbol:'FORG',name:'Forge Works',sector:'Manufacturing',base:41275,color:'#9baff1'}
] as const;
export type Company=typeof companies[number];
export type Candle={tick:number;open:number;high:number;low:number;close:number;volume:number};
export interface MarketProvider{quote(c:Company,tick:number):Candle;label:string}
export const tickNow=()=>Math.floor(Date.now()/60000);
const wave=(x:number)=>Math.sin(2*Math.PI*x);
export function synthetic(seed=73):MarketProvider{
 function close(c:Company,t:number){const k=companies.indexOf(c)+1,s=seed%720;
 const p=((t%720)+720)%720;
 return Math.max(100,Math.round(c.base*(1+.044*wave((p+s)/360)+.078*wave((p+k*23+s)/144)+.018*wave((p*k+s)/60)+.004*wave((p*7+k+s)/18))))}
 return {label:'Synthetic exchange',quote(c,t){const open=close(c,t-1),last=close(c,t),v=Math.abs(wave((t%720+seed+c.base)/24));return {tick:t,open,close:last,high:Math.ceil(Math.max(open,last)*(1+.002*v)),low:Math.floor(Math.min(open,last)*(1-.002*v)),volume:Math.round(350+v*2750)}}}
}
export const money=(paise:number,decimals=0)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:decimals,minimumFractionDigits:decimals}).format(paise/100);
export function marketSnapshot(t=tickNow(),seed=73){const provider=synthetic(seed);return companies.map(c=>{const bars=Array.from({length:96},(_,i)=>provider.quote(c,t-95+i));const price=bars.at(-1)!.close;return {...c,price,change:(price/bars[35].close-1)*100,bars}})}
export type Quote=ReturnType<typeof marketSnapshot>[number];
