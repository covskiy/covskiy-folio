/** containerAnimation может прийти значением или геттером-функцией. */
export const resolveCA = (ca) => (typeof ca === "function" ? ca() : ca);
