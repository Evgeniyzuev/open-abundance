// The islands speak the person's language: Russian for ru, English for every other app language.
// mountIslands sets it on every opening; the /islands sandbox stays Russian.
let lang = "ru";
export const setLang = (locale) => {
  lang = locale === "ru" ? "ru" : "en";
};
export const t = (ru, en) => (lang === "ru" ? ru : en);
