import {NextRequest,NextResponse} from 'next/server';
import {z,ZodError} from 'zod';
import {randomUUID} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {transaction,DomainError,type Tx} from '@/lib/db';
import {hostedId,identify,isAdmin,rate} from '@/lib/identity';
import {assign,answer,seed,lessonSchema} from '@/lib/lessons';
import {orderInput,place,cancel} from '@/lib/trading';
import {companies} from '@/lib/market';
import {snapshot} from '@/lib/state';
import {objectives} from '@/lib/curriculum';
import {groupAction} from '@/lib/social';
import {prepareDraft,mentorReply} from '@/lib/ai';
import {calculators,calculate} from '@/lib/finance';
export const runtime='nodejs';
const short=z.string().trim().min(1).max(80),symbol=z.enum(companies.map(c=>c.symbol));
const profile=z.object({name:z.string().trim().min(2).max(32),adult:z.boolean(),share:z.boolean(),level:z.enum(['Beginner','Some experience','Confident']),goal:short,minutes:z.enum(['10','20','30']),reminder:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),remind:z.boolean(),topics:z.string().max(160),assessment:z.enum(['essentials','borrow','skip']),avatar:z.enum(['Compass','Leaf','Mountain'])});
async function action(tx:Tx,id:string,op:string,data:unknown){
 switch(op){
 case 'state':return null;
 case 'profile':{const p=profile.parse(data);if(p.share&&!p.adult)throw new DomainError('Learning leagues are available to adults only');if(!p.adult||!p.share){await tx.run('DELETE FROM leagues WHERE creator=?',[id]);await tx.run('DELETE FROM members WHERE owner=?',[id])}
 await tx.run('UPDATE profiles SET name=?,preferences=?,adult=?,share=?,onboarded=1 WHERE id=?',[p.name,JSON.stringify({...p,remind:p.remind?'on':'off',track:p.assessment==='essentials'?'Applied practice':'Guided fundamentals'}),Number(p.adult),Number(p.share),id]);return null}
 case 'lesson':return assign(tx,id,short.parse(data));
 case 'answer':{const p=z.object({id:short,choice:z.number().int().min(0).max(2)}).parse(data);return answer(tx,id,p.id,p.choice)}
 case 'order':return place(tx,id,orderInput.parse(data));
 case 'cancel':return cancel(tx,id,z.uuid().parse(data));
 case 'watch':{const s=symbol.parse(data);const [v]=await tx.rows('SELECT symbol FROM watchlist WHERE owner=? AND symbol=?',[id,s]);await tx.run(v?'DELETE FROM watchlist WHERE owner=? AND symbol=?':'INSERT INTO watchlist VALUES(?,?)',[id,s]);return null}
 case 'journal':return tx.run('INSERT INTO journals VALUES(?,?,?,?)',[randomUUID(),id,z.string().trim().min(5).max(800).parse(data),new Date().toISOString()]);
 case 'group':{const v=z.object({action:z.enum(['create','join','leave','renew']),value:short}).parse(data);await rate(tx,'group/'+id,8);return groupAction(tx,id,v.action,v.value)}
 case 'removeMember':{const v=z.object({group:z.uuid(),member:z.uuid()}).parse(data);const [g]=await tx.rows('SELECT id FROM leagues WHERE id=? AND creator=?',[v.group,id]);if(!g||v.member===id)throw new DomainError('Group owner access required',403);return tx.run('DELETE FROM members WHERE league=? AND owner=?',[v.group,v.member])}
 case 'plan':{const p=z.object({tool:short,values:z.array(z.number()).max(8)}).parse(data);const c=calculators.find(k=>k.name===p.tool);if(!c||calculate(c,p.values)===null)throw new DomainError('Choose valid scenario assumptions');await tx.run('INSERT INTO plans VALUES(?,?,?) ON CONFLICT(owner,tool) DO UPDATE SET inputs=excluded.inputs',[id,p.tool,JSON.stringify(p.values)]);return null}
 case 'mentor':{const p=z.object({question:z.string().trim().min(2).max(600),style:short,context:z.boolean()}).parse(data);const state=await snapshot(tx,id);const o=objectives.find(o=>o.id===state.next)!;const largest=[...state.wallet.holdings].sort((a,b)=>b.basis-a.basis)[0];return {source:'Offline reference mentor',text:mentorReply(p.question,p.style,p.context?o.title:'Needs and wants',p.context?state.mastery.filter(x=>x.score<2).map(m=>objectives.find(o=>o.id===m.objective)!.title):[],p.context?(largest?'Your largest holding by cost is '+largest.symbol+'.':'Your virtual portfolio is all cash.'):'Portfolio context is off.')}}
 case 'admin':{if(!isAdmin(id))throw new DomainError('Administrator access required',403);
 const p=z.object({action:z.enum(['list','approve','reject','xp','provider','reference']),value:z.string().max(2000).default(''),key:z.string().max(80).default('')}).parse(data);
 if(p.action==='approve'||p.action==='reject'){const [r]=await tx.rows<{body:string}>("SELECT body FROM lessons WHERE id=? AND status='pending'",[p.key]);if(!r)throw new DomainError('Draft unavailable');lessonSchema.parse(JSON.parse(r.body));await tx.run('UPDATE lessons SET status=? WHERE id=?',[p.action==='approve'?'approved':'rejected',p.key])}
 if(p.action==='xp'||p.action==='provider'){const val=p.action==='xp'?String(z.coerce.number().int().min(1).max(100).parse(p.value)):z.enum(['true','false']).parse(p.value);await tx.run('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',[p.action==='xp'?'lesson_xp':'ai_disabled',val])}
 if(p.action==='reference')await tx.run('UPDATE objectives SET reference=? WHERE id=?',[z.string().min(20).parse(p.value),p.key]);
 if(p.action!=='list')await tx.run('INSERT INTO audit VALUES(?,?,?,?)',[randomUUID(),id,p.action+'/'+p.key,new Date().toISOString()]);
 return {queue:await tx.rows("SELECT id,body FROM lessons WHERE status='pending' LIMIT 40"),usage:await tx.rows('SELECT day,provider,SUM(tokens) AS reserved FROM ai_usage GROUP BY day,provider ORDER BY day DESC LIMIT 30'),settings:await tx.rows('SELECT * FROM settings')}}
 case 'delete':if(data!=='DELETE')throw new DomainError('Type DELETE to confirm');return tx.run('DELETE FROM profiles WHERE id=?',[id]);
 default:throw new DomainError('Unknown command',404);
 }}
export async function POST(req:NextRequest){
 try{
 const origin=req.headers.get('origin');if(origin && origin!==(process.env.APP_ORIGIN || req.nextUrl.protocol+'//'+req.headers.get('host')))throw new DomainError('Invalid request origin',403);
 if(!req.headers.get('content-type')?.startsWith('application/json'))throw new DomainError('JSON required',415);
 const raw=await req.text();if(raw.length>8192)throw new DomainError('Request too large',413);
 const {op,data}=z.object({op:short,data:z.unknown().optional()}).parse(JSON.parse(raw));
 const verified=await hostedId(req);
 const identity=await transaction(async tx=>{await seed(tx);const actor=await identify(tx,verified,req.cookies.get('mq_session')?.value,op==='state');await rate(tx,'cmd/'+actor.id,160);return actor});
 const {id,token}=identity;
 if(op==='delete'&&verified && data==='DELETE'){const key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!key)throw new DomainError('Account deletion requires administrator configuration',503);
 const {error}=await createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,key).auth.admin.deleteUser(verified);if(error)throw new DomainError('Deletion could not be completed',503)}
 let result:unknown=await transaction(tx=>action(tx,id,op,data));
 if(op==='lesson'){const preparation=await prepareDraft(id,String(data));result={...(result as object),preparation}}
 const state=op==='delete'?null:await transaction(tx=>snapshot(tx,id));
 const res=NextResponse.json({result,state},{headers:{'Cache-Control':'private, no-store'}});
 if(token)res.cookies.set('mq_session',token,{httpOnly:true,sameSite:'strict',secure:req.nextUrl.protocol==='https:',path:'/',maxAge:2592000});
 if(op==='delete')res.cookies.delete('mq_session');return res;
 }catch(e){const status=e instanceof DomainError?e.status:e instanceof ZodError||e instanceof SyntaxError?400:500;
 if(status===500)console.error('MarketQuest server error',e instanceof Error?e.name:'Unknown');
 return NextResponse.json({error:e instanceof DomainError?e.message:status===400?'Check the submitted values.':'Unable to complete this action. Check server configuration and retry.'},{status,headers:{'Cache-Control':'no-store'}})}
}

