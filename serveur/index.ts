// Point d'entrée de la fonction Supabase « amis ». Tout se passe dans amis.js.
import postgres from 'npm:postgres@3.4.7';
import { repond } from './amis.js';

const base = Deno.env.get('SUPABASE_DB_URL')!;   // fourni par Supabase, jamais écrit dans le code
const sql = postgres(base, { prepare: false, max: 3, idle_timeout: 20, connect_timeout: 10 });
Deno.serve(req => repond(req, sql, { sel: base }));
