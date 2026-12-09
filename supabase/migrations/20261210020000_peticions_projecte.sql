-- Formulari de Contacte: breu explicació del projecte quan es marca Cartelleria i/o Branding.
alter table public.contact_requests
  add column if not exists posters_desc text check (posters_desc is null or length(posters_desc) <= 1000),
  add column if not exists branding_desc text check (branding_desc is null or length(branding_desc) <= 1000);

grant insert (posters_desc, branding_desc) on public.contact_requests to anon, authenticated;
