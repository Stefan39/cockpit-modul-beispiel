-- Rechte der Rolle `notizen_code`, mit der der Code des Moduls arbeitet. Der Installer legt die Rolle an und führt die Datei
-- bei jeder Installation aus, sie ist wiederholbar. `GRANT ALL` lehnt er ab.
--
-- Eine gestrichene `GRANT`-Zeile nimmt ein schon vergebenes Recht nicht zurück: Dafür braucht es ein `REVOKE` in dieser Datei.
--
-- Die Views braucht hier niemand: Die Leserolle des Cockpits bekommt ihr Recht vom Installer.
GRANT USAGE ON SCHEMA notizen TO notizen_code;

-- notizen.notiz: lesen; anlegen nur Titel, Text und Name (Nummer und Zeit setzt die Datenbank); ändern nur die Löschmarke.
-- Kein DELETE.
GRANT SELECT ON notizen.notiz TO notizen_code;
GRANT INSERT (titel, text, erstellt_von) ON notizen.notiz TO notizen_code;
GRANT UPDATE (geloescht_am, geloescht_von) ON notizen.notiz TO notizen_code;
