import en from "./en";
import hi from "./hi";

const translations: Record<string, Record<string, string>> = { en, hi };

export function t(key: string, lang: "en" | "hi" = "en"): string {
  return translations[lang]?.[key] ?? key;
}

export default { t };
