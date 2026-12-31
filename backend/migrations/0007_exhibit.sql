-- The New Year exhibition on the front page (internal/exhibit): three halls, the works hanging in them, and the
-- visitors' likes. The owner fills it on /admin/exhibit. Files are stored once by the hash of their bytes, which is
-- also their address, so browsers may keep them forever.
CREATE TABLE exhibit_media (
    hash       text PRIMARY KEY,
    type       text NOT NULL,
    data       bytea NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE exhibit_halls (
    slug     text PRIMARY KEY,
    position int  NOT NULL,
    prompt   text NOT NULL DEFAULT '',          -- the task exactly as the models got it
    source   text REFERENCES exhibit_media,     -- what they got with it (the dog's photo)
    source_w int  NOT NULL DEFAULT 0,
    source_h int  NOT NULL DEFAULT 0
);

CREATE TABLE exhibit_works (
    id         text PRIMARY KEY,
    hall       text NOT NULL REFERENCES exhibit_halls,
    position   int  NOT NULL DEFAULT 0,
    model      text NOT NULL,
    tool       text NOT NULL DEFAULT '',
    note       text NOT NULL DEFAULT '',
    media      text REFERENCES exhibit_media,   -- the picture or the video in full
    preview    text REFERENCES exhibit_media,   -- what the page shows first: a smaller picture, the video's poster, the app's screenshot
    preview_w  int  NOT NULL DEFAULT 0,
    preview_h  int  NOT NULL DEFAULT 0,
    app_url    text NOT NULL DEFAULT '',
    cost_usd   double precision,                -- null = not known: the page leaves it out
    seconds    int,
    attempts   int,
    published  boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- One like per visitor and work; voter is a hash of the browser's cookie, as in pair_votes.
CREATE TABLE exhibit_likes (
    work_id    text NOT NULL REFERENCES exhibit_works ON DELETE CASCADE,
    voter      text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (work_id, voter)
);

INSERT INTO exhibit_halls (slug, position, prompt) VALUES
    ('dog', 1, 'Сделать поздравительную картинку для моей любимой собачки (которую я встретил в Тае), чтобы поздравить ее с новым годом'),
    ('film', 2, 'Сделать видео где я и моя девушка "выдуманная" (к сожалению) весело отмечаем новый год в кругу её семьи (у нее 4 брата)'),
    ('duck', 3, 'Сделай сайт, где можно получить новогоднее пожелание от другого человека, но только если сам оставишь 3 послания. А если 5 посланий, то получишь рецепт классной уточки в духовке.');

GRANT SELECT, INSERT, UPDATE, DELETE ON exhibit_media, exhibit_halls, exhibit_works, exhibit_likes TO arena_app;
