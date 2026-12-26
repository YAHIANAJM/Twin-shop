-- 024: the Workshops page (work sent to / received from outside workshops, paid per piece). Assistants get it by default; the Director can still change this per person.
-- The jobs themselves are saved as records of kind 'workshops' (erp_records), so no new table is needed.
insert into role_page_access (role, page) values ('assistant', 'Workshops') on conflict do nothing;
