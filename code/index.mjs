// Erzeugt von `npm run bauen` aus src/. Nicht von Hand ändern.

// node_modules/@stefan39/cockpit/dist/modul-api.js
function modul(beschreibung) {
  return beschreibung;
}

// src/pruefen.ts
var TITEL_HOECHSTENS = 120;
var LAENGE = { standard: 500, mindestens: 50, hoechstens: 5e3 };
function hoechstlaenge(wert) {
  if (typeof wert !== "number" || !Number.isFinite(wert)) {
    return LAENGE.standard;
  }
  return Math.min(LAENGE.hoechstens, Math.max(LAENGE.mindestens, Math.floor(wert)));
}
var VERBOTEN = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B-\u200D\u202A-\u202E\u2066-\u2069\uFEFF]/u;
var zeichen = (wert) => [...wert].length;
function eingabeLesen(formular) {
  return { titel: (formular["titel"] ?? "").trim(), text: (formular["text"] ?? "").replaceAll("\r\n", "\n").trim() };
}
function feldFehler(wert, name, hoechstens, erlaubt) {
  if (wert === "") {
    return `Bitte geben Sie ${name} ein.`;
  }
  if (!erlaubt(wert)) {
    return "Bitte entfernen Sie Steuerzeichen und unsichtbare Zeichen.";
  }
  return zeichen(wert) > hoechstens ? `Bitte kürzen Sie auf höchstens ${String(hoechstens)} Zeichen (jetzt ${String(zeichen(wert))}).` : void 0;
}
function eingabePruefen({ titel, text }, laenge) {
  const titelFehler = feldFehler(titel, "einen Titel", TITEL_HOECHSTENS, (wert) => !VERBOTEN.test(wert) && !/[\n\t]/.test(wert));
  const textFehler = feldFehler(text, "einen Text", laenge, (wert) => !VERBOTEN.test(wert));
  if (titelFehler === void 0 && textFehler === void 0) {
    return void 0;
  }
  return { ...titelFehler === void 0 ? {} : { titel: titelFehler }, ...textFehler === void 0 ? {} : { text: textFehler } };
}
function nummer(wert) {
  return /^[1-9][0-9]{0,17}$/.test(wert ?? "") ? wert : void 0;
}

// src/speicher.ts
var ZEILEN_HOECHSTENS = 100;
async function notizenLesen(db) {
  const { rows } = await db.query(
    `SELECT id::text AS id, titel, text, erstellt_von, erstellt_am FROM notizen.notiz
      WHERE geloescht_am IS NULL ORDER BY erstellt_am DESC, id DESC LIMIT ${String(ZEILEN_HOECHSTENS)}`
  );
  return rows;
}
async function notizAnlegen(db, { titel, text }, von) {
  const { rows } = await db.query("INSERT INTO notizen.notiz (titel, text, erstellt_von) VALUES ($1, $2, $3) RETURNING id::text AS id", [titel, text, von]);
  return rows[0]?.id ?? "";
}
async function notizAblegen(db, id, von) {
  const { rows } = await db.query("UPDATE notizen.notiz SET geloescht_am = now(), geloescht_von = $2 WHERE id = $1 AND geloescht_am IS NULL RETURNING id", [id, von]);
  return rows.length > 0;
}

// src/index.ts
var HINWEISE = /* @__PURE__ */ new Map([
  ["angelegt", "Die Notiz ist gespeichert."],
  ["abgelegt", "Die Notiz ist abgelegt."],
  ["schon", "Diese Notiz gibt es nicht, oder sie ist schon abgelegt."]
]);
var zeitpunkt = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });
async function seite(kern, { hinweis, eingabe, fehler }) {
  const laenge = hoechstlaenge((await kern.einstellungen())["hoechstlaenge"]);
  const notizen = await notizenLesen(kern.db);
  return {
    art: "seite",
    titel: "Notizen",
    ansicht: "liste",
    daten: {
      hinweis,
      fehler: fehler ?? {},
      eingabe: eingabe ?? { titel: "", text: "" },
      laenge,
      titelHoechstens: TITEL_HOECHSTENS,
      gekuerzt: notizen.length === ZEILEN_HOECHSTENS,
      notizen: notizen.map((notiz) => ({ ...notiz, am: zeitpunkt.format(notiz.erstellt_am) }))
    }
  };
}
async function protokollieren(kern, satz) {
  try {
    await kern.protokoll(satz);
  } catch {
  }
}
async function angelegtMelden(kern, id) {
  let zusatz = "";
  try {
    await kern.ereignis("notiz-angelegt", { nummer: Number(id) });
  } catch {
    zusatz = ", Ereignis nicht gemeldet";
  }
  await protokollieren(kern, `Notiz ${id} angelegt${zusatz}`);
}
async function anlegen({ formular, konto }, kern) {
  const eingabe = eingabeLesen(formular);
  const fehler = eingabePruefen(eingabe, hoechstlaenge((await kern.einstellungen())["hoechstlaenge"]));
  if (fehler !== void 0) {
    return seite(kern, { eingabe, fehler });
  }
  await angelegtMelden(kern, await notizAnlegen(kern.db, eingabe, konto.name));
  return { art: "weiter", pfad: "/?hinweis=angelegt" };
}
async function ablegen({ parameter, konto }, kern) {
  const id = nummer(parameter["id"]);
  if (id === void 0) {
    return { art: "nicht-gefunden" };
  }
  if (!await notizAblegen(kern.db, id, konto.name)) {
    return { art: "weiter", pfad: "/?hinweis=schon" };
  }
  await protokollieren(kern, `Notiz ${id} abgelegt`);
  return { art: "weiter", pfad: "/?hinweis=abgelegt" };
}
var index_default = modul({
  routen: [
    { methode: "GET", pfad: "/", bearbeiten: (anfrage, kern) => seite(kern, { hinweis: HINWEISE.get(anfrage.abfrage["hinweis"] ?? "") }) },
    { methode: "POST", pfad: "/", recht: "pflegen", bearbeiten: anlegen },
    { methode: "POST", pfad: "/:id/ablegen", recht: "pflegen", bearbeiten: ablegen }
  ]
});
export {
  index_default as default
};
