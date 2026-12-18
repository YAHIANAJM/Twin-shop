-- 007: which pages a person may open is chosen per person (invitation and Users & Permissions).
-- NULL = no personal choice: the role default applies (director: everything, assistant: role_page_access).
-- A list = exactly those pages (an empty list = no module at all). Names are the sidebar titles.
alter table users add column pages text[];
alter table user_invitations add column pages text[];
