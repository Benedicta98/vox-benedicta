/**
 * Angol megszámolt főnév: „1 seat”, „2 seats”. Csak az `L(magyar, angol)` angol változatában használatos: a magyarban a számnév után mindig egyes szám áll.
 * `more`: a rendhagyó többes szám, például `many(n, 'constituency', 'constituencies')`.
 */
export const many = (n: number, one: string, more = one + 's'): string => (n === 1 ? one : more);
