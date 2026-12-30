-- L'agenda commun de la carte techno : pseudos, amis, groupes, et qui va à quelle soirée.
-- Tout est rangé dans un schéma à part, que Supabase n'expose pas : seule la fonction « amis » peut le lire.
create schema if not exists amis;
revoke all on schema amis from public;

create table amis.personnes (
  id integer generated always as identity primary key,
  nom text not null,
  cle_nom text not null unique,              -- « Léa_57 » et « lea57 » sont le même pseudo
  empreinte text not null unique,            -- empreinte du code perso ; le code lui-même reste sur le téléphone de la personne
  invitation text not null unique,           -- code de son lien « ajoute-moi »
  vu date not null default current_date,     -- un pseudo abandonné plus d'un an est effacé
  moderateur boolean not null default false, -- voit le registre des pseudos ; se donne à la main, dans la base seulement
  cree timestamptz not null default now()
);

create table amis.amities (                  -- une ligne par paire, le plus petit numéro d'abord
  a integer not null references amis.personnes on delete cascade,
  b integer not null references amis.personnes on delete cascade,
  demandeur integer not null,
  acceptee boolean not null default false,
  cree timestamptz not null default now(),
  primary key (a, b), check (a < b), check (demandeur in (a, b))
);
create index on amis.amities (b);

create table amis.refus (                    -- « qui » a refusé ou retiré « contre », qui ne peut plus redevenir ami tout seul
  qui integer not null references amis.personnes on delete cascade,
  contre integer not null references amis.personnes on delete cascade,
  primary key (qui, contre)
);
create index on amis.refus (contre);

create table amis.groupes (
  id integer generated always as identity primary key,
  nom text not null,
  invitation text not null unique,
  chef integer references amis.personnes on delete set null,
  cree timestamptz not null default now()
);
create index on amis.groupes (chef);

create table amis.membres (
  groupe integer not null references amis.groupes on delete cascade,
  personne integer not null references amis.personnes on delete cascade,
  cree timestamptz not null default now(),
  primary key (groupe, personne)
);
create index on amis.membres (personne);

create table amis.sorties (                  -- « j'y vais »
  personne integer not null references amis.personnes on delete cascade,
  soiree text not null,                      -- identifiant de la soirée sur la carte
  jour date not null,
  infos jsonb not null,                      -- nom, date, salle, ville, lien : l'agenda reste lisible si la soirée quitte la carte
  cree timestamptz not null default now(),
  primary key (personne, soiree)
);
create index on amis.sorties (jour);

create table amis.freins (                   -- compteurs contre les robots, effacés au bout de deux jours
  cle text not null,
  heure timestamptz not null,
  nb integer not null default 1,
  primary key (cle, heure)
);

-- Ceinture et bretelles : même si le schéma était exposé un jour, personne ne pourrait lire ces tables sans passer par la fonction.
alter table amis.personnes enable row level security;
alter table amis.amities enable row level security;
alter table amis.refus enable row level security;
alter table amis.groupes enable row level security;
alter table amis.membres enable row level security;
alter table amis.sorties enable row level security;
alter table amis.freins enable row level security;
