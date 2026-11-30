import {type Tx,mode} from './db';
import {book,settle,type Order} from './trading';
import {marketSnapshot,tickNow} from './market';
import {dayIST,streakOf,objectives} from './curriculum';
import {type Mastery} from './lessons';
import {leagues} from './social';
import {isAdmin} from './identity';
export async function snapshot(tx:Tx,id:string){
 const t=tickNow();await settle(tx,id,t);const wallet=await book(tx,id);
 const [profile]=await tx.rows<{name:string;onboarded:number;adult:number;share:number;preferences:string}>('SELECT name,onboarded,adult,share,preferences FROM profiles WHERE id=?',[id]);
 const xp=await tx.rows<{amount:number;created:string;event:string}>('SELECT amount,created,event FROM xp WHERE owner=? ORDER BY created DESC',[id]);
 const mastery=await tx.rows<Mastery>('SELECT objective,score,attempts,review FROM mastery WHERE owner=?',[id]);
 const completed=xp.filter(x=>x.event.startsWith('lesson/')).map(x=>x.event.slice(7));
 const market=marketSnapshot(t,Number(process.env.MARKET_SEED||73));const day=dayIST();
 const orders=await tx.rows<Order>('SELECT id,symbol,qty,side,kind,cap,price,fee,status,tick,filled_tick,request_id FROM orders WHERE owner=? ORDER BY tick DESC,id DESC LIMIT 100',[id]);
 const history=await tx.rows<Order>("SELECT symbol,qty,side,price,fee,filled_tick FROM orders WHERE owner=? AND status='filled' ORDER BY filled_tick",[id]);
 const equity=market[0].bars.map((bar,idx)=>{let net=10000000;for(const o of history){if(o.filled_tick!>bar.tick)break;
 const c=market.find(c=>c.symbol===o.symbol)!;net+=(o.side==='buy'?1:-1)*o.qty*(c.bars[idx].close-o.price)-o.fee}return net});
 return {mode:mode(),profile:{...profile,preferences:JSON.parse(profile.preferences) as Record<string,string>},admin:isAdmin(id),today:day,tick:t,xp:xp.reduce((s,x)=>s+x.amount,0),streak:streakOf(xp.map(x=>x.created)),todayLessons:xp.filter(x=>x.created===day&&x.event.startsWith('lesson/')).length,weeklyLessons:xp.filter(x=>x.event.startsWith('lesson/')&&x.created>=new Date(Date.now()-6*86400000).toISOString().slice(0,10)).length,completed,mastery,next:objectives.find(o=>!completed.includes(o.id))?.id??objectives.at(-1)!.id,market,wallet,orders,equity,
 watchlist:(await tx.rows<{symbol:string}>('SELECT symbol FROM watchlist WHERE owner=?',[id])).map(x=>x.symbol),
 journals:await tx.rows<{id:string;body:string;created:string}>('SELECT id,body,created FROM journals WHERE owner=? ORDER BY created DESC LIMIT 50',[id]),
 groups:await leagues(tx,id),plans:await tx.rows<{tool:string;inputs:string}>('SELECT tool,inputs FROM plans WHERE owner=?',[id]),
 notices:await tx.rows<{body:string;day:string}>('SELECT body,day FROM notices WHERE owner=? ORDER BY day DESC LIMIT 20',[id])};
}
export type State=Awaited<ReturnType<typeof snapshot>>;

