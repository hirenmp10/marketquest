import {z} from 'zod';
import {objectives,worlds,reviewDay,dayIST} from './curriculum';
import {randomUUID,createHash} from 'node:crypto';
import {DomainError,type Tx} from './db';
export const lessonSchema=z.object({title:z.string().min(2).max(120),objective:z.string(),prerequisites:z.array(z.string()),minutes:z.number().int().positive(),explanation:z.string().max(2500),example:z.string().max(800),application:z.string().max(800),scenario:z.string().max(800),choices:z.array(z.string().max(400)).length(3),correct:z.number().int().min(0).max(2),reason:z.string().max(800),difficulty:z.enum(['Foundation','Practice','Mastery']),summary:z.string().max(800),xp:z.number().int().nonnegative(),sources:z.array(z.string())}).strict();
export type Lesson=z.infer<typeof lessonSchema>;
export type Mastery={objective:string;score:number;attempts:number;review:string};
export async function seed(tx:Tx){
 const [existing]=await tx.rows('SELECT id FROM objectives LIMIT 1');if(existing)return;
 for(const w of worlds)await tx.run('INSERT INTO worlds VALUES(?,?) ON CONFLICT DO NOTHING',[w.id,w.name]);
 for(const o of objectives)await tx.run('INSERT INTO objectives VALUES(?,?,?,?) ON CONFLICT DO NOTHING',[o.id,o.world,o.title,o.reference]);
}
const tasks=[
 ['An allowance is ₹A. Essentials cost ₹B. How much remains for other goals?', 'Subtract expenses from income.'],
 ['Your essential spending is ₹B per month. What reserve covers three months?', 'Multiply one month of essentials by three.'],
 ['Two authorized UPI debits of ₹B leave an opening balance of ₹A. What remains?', 'Record each debit once, then subtract both from the opening balance.'],
 ['A loan requires twelve payments of ₹B. What is the total repayment before fees?', 'Multiply the instalment by the number of payments.'],
 ['A learner contributes ₹B every month for six months. How much principal was contributed?', 'Investment contributions are separate from gains or losses.'],
 ['A fictional business has 100 shares outstanding worth ₹B each. What is its market capitalization?', 'Multiply price per share by shares outstanding.'],
 ['A shop earns ₹A in sales and incurs ₹B in expenses. What profit does it record?', 'Profit equals revenue less expenses.'],
 ['A virtual fill costs ₹B per share. What is the gross cost of five shares before fees?', 'Gross cost is execution price times quantity.'],
 ['A simulated portfolio falls from ₹A to ₹{low}. What is its absolute drawdown in rupees?', 'Subtract current value from the prior peak.'],
 ['A basket of goods rises from ₹B to ₹{high}. How many more rupees does it cost?', 'Compare the same basket across both price levels.'],
 ['Fixed costs are ₹A. Contribution per sale is ₹100. How many sales cover fixed costs?', 'Divide fixed cost by contribution and round up.'],
 ['A learner saves ₹B monthly for a goal of ₹A. How many full months are needed assuming zero return?', 'Divide the goal by monthly saving and round up.']
];
const conceptChecks=[
 ['Which purchase is usually an essential expense?','Transport to class','An optional streaming upgrade','A second gaming headset'],
 ['What is an emergency fund designed to cover?','Unexpected essential costs','A guaranteed investment return','A planned luxury purchase'],
 ['Someone asks for a UPI PIN to send a refund. What protects the account?','Decline and verify through the bank','Share the PIN for a small refund','Approve the debit first'],
 ['Which comparison helps evaluate two loans?','Total repayment including fees','Only the smallest EMI','Only the advertised loan amount'],
 ['What does a SIP specify?','A regular contribution schedule','A guaranteed return','A single stock recommendation'],
 ['What does owning a share represent?','Part ownership of a company','A guaranteed dividend','A loan to the exchange'],
 ['Why can a profitable shop run short of cash?','Customers may pay after bills fall due','Profit always equals cash','Revenue excludes all credit sales'],
 ['What does a buy limit order control?','Highest acceptable execution price','A guaranteed fill time','Future market direction'],
 ['What can diversification reduce?','Exposure to one company','Every possible loss','All market volatility'],
 ['Which is a fiscal policy decision?','Government spending in its budget','A household choosing a bank','A company setting a product price'],
 ['What does contribution per unit fund first?','Fixed costs before profit','Only advertising costs','Only shareholder dividends'],
 ['Which plan accounts for purchasing power?','Revisit goals as prices change','Assume prices never change','Ignore insurance and emergencies']
];
export function createLesson(id:string,variant:number,score:number,reference?:string):Lesson{
 const o=objectives.find(a=>a.id===id);if(!o)throw new DomainError('Unknown learning objective');
 const w=worlds[o.world-1],n=o.world-1,A=3000+(variant%13)*500,B=200+(variant%7)*50;
 const result=[A-B,3*B,A-2*B,12*B,6*B,100*B,A-B,5*B,B,50,Math.ceil(A/100),Math.ceil(A/B)][n];
 const numeric=tasks[n][0].replaceAll('₹A','₹'+A).replaceAll('₹B','₹'+B).replace('{low}',String(A-B)).replace('{high}',String(B+50));
 const conceptual=(variant+o.index)%2===1;const [question,right,alt1,alt2]=conceptChecks[n];
 const ans=conceptual?right:String(result);const choices=conceptual?[right,alt1,alt2]:[ans,String(result+Math.max(1,Math.round(result*.15))),String(Math.max(0,result-1))];
 const shift=variant%3;const rotated=[...choices.slice(shift),...choices.slice(0,shift)];
 return lessonSchema.parse({title:o.title,objective:o.id,prerequisites:o.index?[w.topics[o.index-1]]:[],minutes:score>1?8:6,explanation:reference||o.reference,example:numeric,application:'Apply this idea to a hypothetical student budget or paper portfolio. Write down one assumption before you decide.',scenario:conceptual?question:numeric,choices:rotated,correct:rotated.indexOf(ans),reason:conceptual?right+'. '+(reference||o.reference):tasks[n][1]+' The result is '+result+'.',difficulty:score>=2?'Mastery':score===1?'Practice':'Foundation',summary:tasks[n][1],xp:40,sources:['MarketQuest Academy · '+w.name]});
}
export async function assign(tx:Tx,owner:string,objective:string){
 const o=objectives.find(x=>x.id===objective);if(!o)throw new DomainError('Unknown objective');
 const m=await tx.rows<Mastery>('SELECT * FROM mastery WHERE owner=?',[owner]);
 const previous=objectives[objectives.indexOf(o)-1];if(previous&&!m.some(x=>x.objective===previous.id&&x.score>0))throw new DomainError('Complete the previous lesson to unlock this objective');
 const v=m.find(x=>x.objective===o.id);
 const [ref]=await tx.rows<{reference:string}>('SELECT reference FROM objectives WHERE id=?',[o.id]);
 const approved=await tx.rows<{id:string;body:string}>("SELECT id,body FROM lessons WHERE objective=? AND status='approved' AND source!='studio' ORDER BY id",[o.id]);
 const body=createLesson(o.id,v?.attempts??0,v?.score??0,ref.reference);
 const studioId=createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0,32);
 const selected=approved.length?approved[(v?.attempts??0)%approved.length]:null;
 const id=selected?.id??studioId;const lesson=selected?lessonSchema.parse(JSON.parse(selected.body)):body;
 if(!selected)await tx.run("INSERT INTO lessons VALUES(?,?,'1','studio','approved',?) ON CONFLICT DO NOTHING",[id,o.id,JSON.stringify(lesson)]);
 await tx.run('INSERT INTO assignments VALUES(?,?,?) ON CONFLICT DO NOTHING',[owner,id,dayIST()]);
 const publicLesson={...lesson,correct:undefined,reason:undefined};return {id,source:selected?'Reviewed AI cache':'Offline learning studio',...publicLesson};
}
export async function answer(tx:Tx,owner:string,id:string,choice:number){
 const [row]=await tx.rows<{body:string}>("SELECT body FROM lessons JOIN assignments ON assignments.lesson=lessons.id WHERE id=? AND owner=? AND status='approved'",[id,owner]);if(!row)throw new DomainError('Lesson unavailable',404);
 const lesson=lessonSchema.parse(JSON.parse(row.body));const ok=choice===lesson.correct,day=dayIST();
 const [done]=await tx.rows('SELECT id FROM attempts WHERE owner=? AND lesson=? AND correct=1',[owner,id]);if(done)return {ok:true,reason:lesson.reason,earned:0};
 const [m]=await tx.rows<Mastery>('SELECT * FROM mastery WHERE owner=? AND objective=?',[owner,lesson.objective]);
 const score=Math.max(0,Math.min(4,(m?.score??0)+(ok?1:-1)));
 await tx.run('INSERT INTO attempts VALUES(?,?,?,?,?)',[randomUUID(),owner,id,Number(ok),day]);
 await tx.run('INSERT INTO mastery VALUES(?,?,?,?,?) ON CONFLICT(owner,objective) DO UPDATE SET score=excluded.score,attempts=excluded.attempts,review=excluded.review',[owner,lesson.objective,score,(m?.attempts??0)+1,reviewDay(score)]);
 let earned=0;if(ok){const event='lesson/'+lesson.objective;const [prior]=await tx.rows('SELECT event FROM xp WHERE owner=? AND event=?',[owner,event]);
 const revision=!!prior && !!m && m.review<=day;const key=revision?'review/'+lesson.objective+'/'+day:event;
 if(!prior||revision){const [setting]=await tx.rows<{value:string}>("SELECT value FROM settings WHERE key='lesson_xp'");earned=revision?10:Number(setting.value);await tx.run('INSERT INTO xp VALUES(?,?,?,?) ON CONFLICT DO NOTHING',[owner,key,earned,day])}}
 return {ok,reason:lesson.reason,earned};
}

