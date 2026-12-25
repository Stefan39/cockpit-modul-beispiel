-- Modul „Notizen“: die View der Liste mit Detailseite (`ansicht` in `cockpit-modul.yaml`). Abgelegte Notizen fehlen.
-- Der Installer legt sie bei jeder Installation neu an; lesen darf sie seine Leserolle.
CREATE VIEW notizen.v_modul_notizen AS
SELECT n.id::text      AS id,
       n.titel,
       'gruen'::text   AS status,
       n.erstellt_am   AS aktualisiert_am,
       n.erstellt_von  AS angelegt_von,
       n.erstellt_am   AS angelegt_am,
       n.text
  FROM notizen.notiz n
 WHERE n.geloescht_am IS NULL;
