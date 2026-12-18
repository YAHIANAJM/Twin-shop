-- 008: the Delivery Notes page is back in the sidebar; assistants get it by default (the Director can still change this per person).
insert into role_page_access (role, page) values ('assistant', 'Delivery Notes') on conflict do nothing;
