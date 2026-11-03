// ADAS PRO — Edge Function: get-download-url — entrada
// Valida permissões no servidor e retorna URL assinada do Storage
// Deploy: supabase functions deploy get-download-url
// A lógica testável está em handler.ts.

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.0';
import { handler, type DownloadUrlDeps } from './handler.ts';

const deps: DownloadUrlDeps = {
  createUserClient: (authHeader) =>
    createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    ),
  createAdminClient: () =>
    createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    ),
};

if (import.meta.main) {
  serve((req) => handler(req, deps));
}
