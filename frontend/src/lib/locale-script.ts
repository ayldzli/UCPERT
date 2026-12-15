/** Kept apart from i18n.ts (which uses React hooks) so the server layout can import the script. */

export const LOCALE_KEY = "ucpert_lang";

/** Sets <html lang> before the first paint, like the theme script. */
export const LOCALE_SCRIPT = `(function(){try{if(localStorage.getItem("${LOCALE_KEY}")==="tr")document.documentElement.lang="tr";}catch(e){}})();`;
