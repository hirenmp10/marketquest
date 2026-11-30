import {randomBytes,randomUUID} from 'node:crypto';
import {DomainError,type Tx} from './db';
export async function leagues(tx:Tx,owner:string){
 const rows=await tx.rows<{id:string;name:string;creator:string;invite:string;expires:string}>('SELECT g.* FROM leagues g JOIN members m ON m.league=g.id WHERE m.owner=?',[owner]);
 return Promise.all(rows.map(async g=>({id:g.id,creatorId:g.creator,name:g.name,mine:g.creator===owner,invite:g.creator===owner?g.invite:null,expires:g.expires,members:await tx.rows<{id:string;name:string;xp:number}>('SELECT p.id,p.name,COALESCE(SUM(x.amount),0) AS xp FROM members m JOIN profiles p ON p.id=m.owner LEFT JOIN xp x ON x.owner=p.id AND x.created>=? WHERE m.league=? AND p.share=1 GROUP BY p.id,p.name ORDER BY xp DESC,p.name',[new Date(Date.now()-6*86400000).toISOString().slice(0,10),g.id])})));
}
export async function groupAction(tx:Tx,owner:string,action:string,value:string){
 const [p]=await tx.rows<{adult:number;share:number}>('SELECT adult,share FROM profiles WHERE id=?',[owner]);
 if(!p.adult||!p.share)throw new DomainError('Confirm adult eligibility and opt into learning leagues in Profile.',403);
 if(action==='leave'){await tx.run('DELETE FROM leagues WHERE id=? AND creator=?',[value,owner]);await tx.run('DELETE FROM members WHERE league=? AND owner=?',[value,owner]);return}
 if(action==='renew'){await tx.run('UPDATE leagues SET invite=?,expires=? WHERE id=? AND creator=?',[randomBytes(10).toString('hex'),new Date(Date.now()+7*86400000).toISOString(),value,owner]);return}
 const count=await tx.rows('SELECT league FROM members WHERE owner=?',[owner]);if(count.length>=8)throw new DomainError('Eight leagues per learner are supported');
 let id:string=randomUUID();if(action==='create'){await tx.run('INSERT INTO leagues VALUES(?,?,?,?,?)',[id,value,owner,randomBytes(10).toString('hex'),new Date(Date.now()+7*86400000).toISOString()])}
 else {const [g]=await tx.rows<{id:string}>('SELECT id FROM leagues WHERE invite=? AND expires>?',[value,new Date().toISOString()]);if(!g)throw new DomainError('Invitation is invalid or expired');id=g.id}
 await tx.run('INSERT INTO members VALUES(?,?) ON CONFLICT DO NOTHING',[id,owner]);
}

