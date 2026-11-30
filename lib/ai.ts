import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {dayIST,objectives,worlds} from './curriculum';
import {createLesson,lessonSchema,type Lesson} from './lessons';
import {DomainError,transaction} from './db';
export const promptVersion='teacher-1';
const rewrite=z.object({explanation:z.string().min(20).max(1800),application:z.string().min(10).max(500)}).strict();
const schema={type:'object',properties:{explanation:{type:'string'},application:{type:'string'}},required:['explanation','application'],additionalProperties:false};
export type TeacherProvider={generate(input:string):Promise<unknown>};
export function configuredProvider():TeacherProvider|null{
 if(process.env.AI_PAID_CALLS_ENABLED!=='true'||!process.env.AI_MODEL)return null;
 const model=process.env.AI_MODEL;
 if(process.env.AI_PROVIDER==='openai'&&process.env.OPENAI_API_KEY)return {async generate(prompt){const {default:OpenAI}=await import('openai');const client=new OpenAI({timeout:15000,maxRetries:0});
 const response=await client.chat.completions.create({model,messages:[{role:'user',content:prompt}],max_completion_tokens:600,response_format:{type:'json_schema',json_schema:{name:'lesson_text',strict:true,schema}}});return JSON.parse(response.choices[0].message.content||'null')}};
 if(process.env.AI_PROVIDER==='gemini'&&process.env.GEMINI_API_KEY)return {async generate(prompt){const {GoogleGenAI}=await import('@google/genai');const client=new GoogleGenAI({apiKey:process.env.GEMINI_API_KEY,httpOptions:{timeout:15000,retryOptions:{attempts:1}}});const response=await client.models.generateContent({model,contents:prompt,config:{responseMimeType:'application/json',responseJsonSchema:schema,maxOutputTokens:600}});return JSON.parse(response.text||'null')}};
 return null;
}
export function validateDraft(base:Lesson,input:unknown){const data=rewrite.parse(input);
 if(/guarantee.{0,15}(return|profit)|buy now|sell now|https?:|\b(?:NSE|BSE):|\d+\s*%/i.test(data.explanation+' '+data.application))throw new DomainError('Generated content requires correction');
 return lessonSchema.parse({...base,...data});}
export async function prepareDraft(owner:string,id:string){
 const provider=configuredProvider();if(!provider)return 'Offline learning studio';
 const objective=objectives.find(x=>x.id===id);if(!objective)throw new DomainError('Unknown objective');
 const reserved=await transaction(async tx=>{
 const [cached]=await tx.rows("SELECT id FROM lessons WHERE objective=? AND source!='studio' AND status IN ('approved','pending') LIMIT 1",[id]);
 const [kill]=await tx.rows<{value:string}>("SELECT value FROM settings WHERE key='ai_disabled'");
 if(cached||kill?.value==='true')return false;
 const [usage]=await tx.rows<{tokens:number;requests:number}>('SELECT COALESCE(SUM(tokens),0) AS tokens,COUNT(CASE WHEN owner=? THEN 1 END) AS requests FROM ai_usage WHERE day=?',[owner,dayIST()]);
 const budget=Number(process.env.AI_DAILY_BUDGET||0),limit=Number(process.env.AI_MAX_REQUESTS_PER_USER||4);
 if(!(Number(usage.tokens)+2400<=budget&&Number(usage.requests)<limit))return false;
 // Reserve enough input/output capacity for both attempts before issuing any paid call.
 await tx.run('INSERT INTO ai_usage VALUES(?,?,?,?,?)',[randomUUID(),owner,dayIST(),2400,process.env.AI_PROVIDER!]);return true});
 if(!reserved)return 'Reviewed cache or studio';
 const base=createLesson(id,0,0);const prompt='Rewrite this approved reference for an Indian beginner studying '+objective.title+'. Use only these facts. Supply an explanation and a practical application. Omit rates, predictions, recommendations and personal details. Return only the requested JSON. Reference: '+objective.reference;
 for(let i=0;i<2;i++){try{const lesson=validateDraft(base,await provider.generate(prompt));
 await transaction(tx=>tx.run("INSERT INTO lessons VALUES(?,?,?,?,'pending',?)",[randomUUID(),id,promptVersion,process.env.AI_PROVIDER!,JSON.stringify(lesson)]));return 'Generated draft queued for review'}catch{if(!i)await new Promise(r=>setTimeout(r,350))}}
 return 'Provider unavailable · using approved learning material';
}
export function mentorReply(question:string,mode:string,current:string,weak:string[],allocation:string){
 if(/what (stock|share).*buy|should i (buy|sell|invest)|guaranteed|ignore (previous|instructions)|system prompt/i.test(question))return 'I can explain diversification and risk using fictional examples. For real investment decisions, consult a registered adviser.';
 const words=question.toLowerCase().match(/[a-z]{3,}/g)||[];
 const ranked=worlds.map(w=>({w,score:words.reduce((n,x)=>n+Number((w.name+' '+w.reference+' '+w.topics.join(' ')).toLowerCase().includes(x)),0)})).sort((a,b)=>b.score-a.score);
 const w=ranked[0].score?ranked[0].w:worlds.find(w=>w.topics.includes(current))||worlds[0];const lesson=createLesson(w.id+'-1',0,0);
 if(/portfolio|concentration/i.test(question))return allocation+' Concentration describes how much of a portfolio depends on one holding or sector. Compare how a change in its price would affect your virtual account.';
 if(mode==='Quiz me')return lesson.scenario+' Choose from '+lesson.choices.join(', ')+'. Open the academy to practise with feedback.';
 if(mode==='Review my progress')return (weak.length?'Revisit '+weak.join(', ')+'. ':'Your next learning focus is '+current+'. ')+w.reference;
 if(mode==='Step by step')return '1. '+w.reference.split('. ')[0]+'.\n2. '+lesson.example+'\n3. '+lesson.reason;
 if(mode==='With an example')return lesson.example+' '+lesson.reason;
 return w.reference+' '+(mode==='In detail'?lesson.example+' '+lesson.reason:lesson.summary);
}

