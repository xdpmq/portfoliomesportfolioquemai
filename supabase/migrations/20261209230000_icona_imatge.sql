-- Icona del projecte amb imatge: el fitxer va al bucket project-files, a <project_id>/icon/...
-- (les polítiques de Storage per projecte ja deixen pujar-lo a l'admin i veure'l als clients del projecte).
alter table public.projects
  add column icon_path text check (icon_path is null or icon_path like id::text || '/icon/%');
