import { createContext, useContext, useMemo, useState } from "react";

export const CURRENCIES = [
  { code: "INR", symbol: "\u20B9", label: "INR (\u20B9)", locale: "en-IN", rate: 92.4, decimals: 0 },
  { code: "USD", symbol: "$", label: "USD ($)", locale: "en-US", rate: 1, decimals: 2 },
  { code: "EUR", symbol: "\u20AC", label: "EUR (\u20AC)", locale: "en-IE", rate: 0.92, decimals: 2 },
  { code: "GBP", symbol: "\u00A3", label: "GBP (\u00A3)", locale: "en-GB", rate: 0.79, decimals: 2 },
  { code: "JPY", symbol: "\u00A5", label: "JPY (\u00A5)", locale: "ja-JP", rate: 150, decimals: 0 },
];

const BY_CODE = Object.fromEntries(CURRENCIES.map((c) => [c.code, c]));
const KEY = "smartstore_currency";

const CurrencyContext = createContext(null);

export function CurrencyProvider({ children }) {
  const [code, setCodeState] = useState(() => {
    const saved = localStorage.getItem(KEY);
    return saved && BY_CODE[saved] ? saved : "INR";
  });

  const setCode = (next) => {
    if (!BY_CODE[next]) return;
    localStorage.setItem(KEY, next);
    setCodeState(next);
  };

  const value = useMemo(() => {
    const currency = BY_CODE[code] || BY_CODE.INR;
    const fmt = new Intl.NumberFormat(currency.locale, {
      style: "currency",
      currency: currency.code,
      minimumFractionDigits: currency.decimals,
      maximumFractionDigits: currency.decimals,
    });
    const formatPrice = (usdAmount) => fmt.format(Number(usdAmount || 0) * currency.rate);
    const toBase = (displayAmount) => {
      const n = Number(displayAmount);
      return Number.isFinite(n) ? (n / currency.rate).toFixed(2) : "";
    };
    return { code: currency.code, currency, setCode, currencies: CURRENCIES, formatPrice, toBase };
  }, [code]);

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  return useContext(CurrencyContext);
}
