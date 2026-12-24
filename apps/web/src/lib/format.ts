const IST = "Asia/Kolkata";
export const fmtDate = (d: Date | string) => new Date(d).toLocaleDateString("en-IN", { timeZone: IST, day: "numeric", month: "short" });
export const fmtDay = (d: Date | string) => new Date(d).toLocaleDateString("en-IN", { timeZone: IST, weekday: "short", day: "numeric", month: "short" });
export const fmtNum = (n: number) => Intl.NumberFormat("en-IN", { notation: n >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(n);
/** money is stored in paise */
export const fmtInr = (paise: number) => Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);
