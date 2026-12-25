-- Modul „Notizen“, Fachmigration 0001: eine Tabelle mit den Notizen.
--
-- Nie löschen: Eine abgelegte Notiz bekommt `geloescht_am`/`geloescht_von`, ein `DELETE` lehnt ein Trigger ab (wie
-- `cockpit.nie_loeschen()` im Kern, auf den ein Modul nicht zugreifen darf).
--
-- Das Schema `notizen` legt der Installer vorher an.
BEGIN;

CREATE FUNCTION notizen.nie_loeschen()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'nie_loeschen: In % wird nie geloescht', TG_TABLE_NAME;
END;
$$;

CREATE TABLE notizen._migration (
    version        int         PRIMARY KEY,
    herkunft       text        NOT NULL,
    angewendet_am  timestamptz NOT NULL DEFAULT now(),
    angewendet_von text        NOT NULL DEFAULT current_user
);

CREATE TRIGGER migration_nie_loeschen BEFORE DELETE ON notizen._migration
    FOR EACH ROW EXECUTE FUNCTION notizen.nie_loeschen();

CREATE TABLE notizen.notiz (
    id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    titel         text        NOT NULL,
    text          text        NOT NULL,
    erstellt_am   timestamptz NOT NULL DEFAULT now(),
    -- Der Name des Kontos als Text, wie er beim Anlegen lautete.
    erstellt_von  text        NOT NULL,
    geloescht_am  timestamptz,
    geloescht_von text,
    -- Die weiteste Grenze; die engere aus der Einstellung prüft der Code.
    CONSTRAINT notiz_titel_laenge CHECK (char_length(titel) BETWEEN 1 AND 120),
    CONSTRAINT notiz_text_laenge CHECK (char_length(text) BETWEEN 1 AND 5000),
    CONSTRAINT notiz_loeschmarke_vollstaendig CHECK ((geloescht_am IS NULL) = (geloescht_von IS NULL))
);

CREATE TRIGGER notiz_nie_loeschen BEFORE DELETE ON notizen.notiz
    FOR EACH ROW EXECUTE FUNCTION notizen.nie_loeschen();

INSERT INTO notizen._migration (version, herkunft)
VALUES (1, coalesce(nullif(current_setting('fach.herkunft', true), ''), 'unbekannt'));

COMMIT;
