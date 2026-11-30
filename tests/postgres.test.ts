import {it,expect} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
it('applies both migrations and enforces authenticated profile isolation in PostgreSQL',async()=>{
 const pg=new PGlite();try{
 await pg.exec("CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT current_setting('request.jwt.claim.sub',true)::uuid $$; GRANT USAGE ON SCHEMA auth TO authenticated;");
 for(const f of ['001_core.sql','002_rls.sql'])await pg.exec(readFileSync('supabase/migrations/'+f,'utf8'));
 const a='db95e347-1ef6-498c-8ac3-97babfe8a400',b='008e07f8-649c-460a-9b82-1969846ea5cf';
 for(const id of [a,b])await pg.query('INSERT INTO profiles(id,created) VALUES($1,$2)',[id,'2026-01-01']);
 await pg.exec("SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','"+a+"',false);");
 expect((await pg.query('SELECT id FROM profiles')).rows).toEqual([{id:a}]);await expect(pg.exec("UPDATE profiles SET share=1")).rejects.toThrow();await expect(pg.exec('SELECT * FROM wallets')).rejects.toThrow();
 }finally{await pg.close()}
});

