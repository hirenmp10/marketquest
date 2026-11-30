import {NextRequest,NextResponse} from 'next/server';
import {timingSafeEqual} from 'node:crypto';
import {transaction} from '@/lib/db';
import {dayIST} from '@/lib/curriculum';
export async function GET(req:NextRequest){
 const a=Buffer.from(req.headers.get('authorization')||''),key=process.env.CRON_SECRET,b=Buffer.from('Bearer '+key);
 if(!key||a.length!==b.length||!timingSafeEqual(a,b))return NextResponse.json({error:'Unauthorized'},{status:401});
 const d=new Date(),day=dayIST(d),time=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(d);
 const count=await transaction(async tx=>{let n=0;for(const p of await tx.rows<{id:string;preferences:string}>('SELECT id,preferences FROM profiles WHERE onboarded=1')){
 const prefs=JSON.parse(p.preferences);if(prefs.remind!=='on'||time<prefs.reminder||time<'08:00'||time>'21:00')continue;
 const [already]=await tx.rows('SELECT day FROM notices WHERE owner=? AND kind=? AND day=?',[p.id,'lesson',day]);if(already)continue;
 await tx.run('INSERT INTO notices VALUES(?,?,?,?) ON CONFLICT DO NOTHING',[p.id,'lesson',day,'Your academy session is ready. Pick up at your own pace.']);n++}return n});
 return NextResponse.json({created:count},{headers:{'Cache-Control':'no-store'}})
}

