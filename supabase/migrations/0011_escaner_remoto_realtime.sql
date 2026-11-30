-- Escáner remoto: el celular envía códigos al PC por un canal privado de Supabase Realtime.
-- Cada usuario solo puede escuchar y enviar en su propio canal 'escaner:<user_id>'
-- (broadcast para los códigos y respuestas, presence para saber si el otro lado está conectado).
-- El cliente debe abrir el canal con { config: { private: true } } para que se apliquen estas políticas.

create policy "escaner remoto: leer su canal"
on realtime.messages for select to authenticated
using (
  realtime.topic() = 'escaner:' || (select auth.uid())::text
  and realtime.messages.extension in ('broadcast', 'presence')
);

create policy "escaner remoto: enviar en su canal"
on realtime.messages for insert to authenticated
with check (
  realtime.topic() = 'escaner:' || (select auth.uid())::text
  and realtime.messages.extension in ('broadcast', 'presence')
);
