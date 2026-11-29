/** Server-safe theme constants and the pre-paint bootstrap script (see theme.ts). */
export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "agrisync.theme";

export const DARK_QUERY = "(prefers-color-scheme: dark)";

/** Inline, dependency-free version of applyTheme(resolveTheme()) for the root layout <head>. */
export const THEME_BOOTSTRAP = `(function(){try{var t=null;try{t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)})}catch(e){}if(t!=="light"&&t!=="dark")t=matchMedia(${JSON.stringify(DARK_QUERY)}).matches?"dark":"light";var d=document.documentElement;d.setAttribute("data-theme",t);d.style.colorScheme=t;var l=document.getElementById("theme-light"),k=document.getElementById("theme-dark");if(l)l.media=t==="light"?"all":"not all";if(k)k.media=t==="dark"?"all":"not all"}catch(e){}})()`;
