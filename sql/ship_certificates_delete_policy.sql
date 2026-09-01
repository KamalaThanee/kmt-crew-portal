alter table public.ship_certificates enable row level security;

drop policy if exists "Allow anon ship certificates delete"
on public.ship_certificates;

create policy "Allow anon ship certificates delete"
on public.ship_certificates
for delete
using (true);
