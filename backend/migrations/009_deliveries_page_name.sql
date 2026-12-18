-- 009: the page is called Deliveries (opening a real delivery for a client), not Delivery Notes.
update role_page_access set page = 'Deliveries' where page = 'Delivery Notes';
update users set pages = array_replace(pages, 'Delivery Notes', 'Deliveries') where pages is not null;
