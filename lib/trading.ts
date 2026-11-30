import {randomUUID} from 'node:crypto';
import {DomainError,type Tx} from './db';
import {companies,synthetic,tickNow,type Company} from './market';
import {z} from 'zod';
export const orderInput=z.object({symbol:z.enum(companies.map(x=>x.symbol)),side:z.enum(['buy','sell']),kind:z.enum(['market','limit']),qty:z.number().int().min(1).max(100000),cap:z.number().int().min(0).max(100000000),requestId:z.uuid(),tick:z.number().int()}).strict();
type Ticket=z.infer<typeof orderInput>;
export type Order={id:string;symbol:string;qty:number;side:'buy'|'sell';kind:string;cap:number;price:number;fee:number;status:string;tick:number;filled_tick:number|null;request_id:string};
export type Holding={symbol:string;qty:number;basis:number};
type Wallet={cash:number;realized:number};
function bps(key:string,d:number){return z.coerce.number().int().min(0).max(200).parse(process.env[key]??d)}
export const fee=(gross:number)=>Math.ceil(gross*bps('MARKET_FEE_BPS',10)/10000);
function execution(c:Company,t:number,side:string){
 const price=synthetic(Number(process.env.MARKET_SEED||73)).quote(c,t).close;
 return Math.round(price*(1+(side==='buy'?1:-1)*bps('MARKET_SLIPPAGE_BPS',5)/10000));
}
export async function book(tx:Tx,owner:string){
 const [w]=await tx.rows<Wallet>('SELECT cash,realized FROM wallets WHERE owner=?',[owner]);
 const holdings=await tx.rows<Holding>('SELECT symbol,qty,basis FROM holdings WHERE owner=? AND qty>0',[owner]);
 const pending=await tx.rows<Order>("SELECT * FROM orders WHERE owner=? AND status='pending' ORDER BY tick,id",[owner]);
 const reserved=pending.filter(o=>o.side==='buy').reduce((s,o)=>s+o.qty*o.cap+fee(o.qty*o.cap),0);
 return {...w,holdings,reserved,available:w.cash-reserved,pending};
}
async function fill(tx:Tx,owner:string,o:Order,price:number,t:number){
 const [h]=await tx.rows<Holding>('SELECT * FROM holdings WHERE owner=? AND symbol=?',[owner,o.symbol]);
 const gross=o.qty*price,cost=fee(gross),buy=o.side==='buy',oldQty=h?.qty??0,oldBasis=h?.basis??0;
 if(!buy && o.qty>oldQty)throw new DomainError('Insufficient shares');
 const basisUsed=buy?0:Math.round(oldBasis*o.qty/oldQty);
 const change=buy?-(gross+cost):gross-cost;
 await tx.run('UPDATE wallets SET cash=cash+?,realized=realized+? WHERE owner=?',[change,buy?0:change-basisUsed,owner]);
 await tx.run('INSERT INTO holdings(owner,symbol,qty,basis) VALUES(?,?,?,?) ON CONFLICT(owner,symbol) DO UPDATE SET qty=excluded.qty,basis=excluded.basis',[owner,o.symbol,oldQty+(buy?o.qty:-o.qty),oldBasis+(buy?gross+cost:-basisUsed)]);
 await tx.run("UPDATE orders SET status='filled',price=?,fee=?,filled_tick=? WHERE id=?",[price,cost,t,o.id]);
}
export async function settle(tx:Tx,owner:string,t=tickNow()){
 const pending=await tx.rows<Order>("SELECT * FROM orders WHERE owner=? AND status='pending' ORDER BY tick,id",[owner]);
 for(const o of pending){const c=companies.find(x=>x.symbol===o.symbol)!;
  // A full synthetic cycle covers every possible quote.
  for(let i=o.tick;i<=Math.min(t,o.tick+720);i++){const price=execution(c,i,o.side);
   if(o.side==='buy'?price<=o.cap:price>=o.cap){await fill(tx,owner,o,price,i);break}}
 }
}
export async function place(tx:Tx,owner:string,raw:Ticket,t=tickNow()){
 const a=orderInput.parse(raw);
 const [prev]=await tx.rows<Order>('SELECT * FROM orders WHERE owner=? AND request_id=?',[owner,a.requestId]);
 if(prev){if(prev.symbol!==a.symbol||prev.side!==a.side||prev.qty!==a.qty||prev.kind!==a.kind||prev.cap!==a.cap)throw new DomainError('Request ID already used',409);return prev.id}
 if(Math.abs(t-a.tick)>1)throw new DomainError('Quote expired. Refresh the exchange.',409);
 if((a.kind==='limit')!==(a.cap>0))throw new DomainError('Enter a valid limit price');
 await settle(tx,owner,t);const b=await book(tx,owner);
 const price=execution(companies.find(c=>c.symbol===a.symbol)!,t,a.side);
 const reserve=a.kind==='limit'?a.cap:price;
 if(a.side==='buy' && a.qty*reserve+fee(a.qty*reserve)>b.available)throw new DomainError('Insufficient available virtual cash');
 const held=b.holdings.find(h=>h.symbol===a.symbol)?.qty??0;
 const locked=b.pending.filter(o=>o.symbol===a.symbol&&o.side==='sell').reduce((s,o)=>s+o.qty,0);
 if(a.side==='sell' && a.qty>held-locked)throw new DomainError('Insufficient available shares');
 const id=randomUUID();await tx.run("INSERT INTO orders(id,owner,request_id,symbol,side,kind,qty,cap,status,tick) VALUES(?,?,?,?,?,?,?,?,'pending',?)",[id,owner,a.requestId,a.symbol,a.side,a.kind,a.qty,a.cap,t]);
 if(a.kind==='market'){const [o]=await tx.rows<Order>('SELECT * FROM orders WHERE id=?',[id]);await fill(tx,owner,o,price,t)}else await settle(tx,owner,t);
 return id;
}
export async function cancel(tx:Tx,owner:string,id:string){await settle(tx,owner);const [o]=await tx.rows<Order>('SELECT status FROM orders WHERE id=? AND owner=?',[id,owner]);if(o?.status!=='pending')throw new DomainError('Only your pending orders can be cancelled');await tx.run("UPDATE orders SET status='cancelled' WHERE id=? AND owner=?",[id,owner])}

