/**
 * Személynevek összehasonlító kulcsa. A kitalált nevek sorsolása (people.ts) elveti azt a nevet, amelynek kulcsa egy valós személy kulcsával egyezik
 * (az adatcsomag minden névsorából és a szövetségi jelöltnyilvántartásból épített szűrő: realkeys.ts), így kitalált szereplő nem viselheti valós politikus nevét.
 * A kulcs: a keresztnév osztálya (becenevek összevonva) + szóköz + a vezetéknév; kisbetűs, ékezet nélküli, középső nevek, kezdőbetűk és utótagok nélkül.
 * Ugyanezt a függvényt használja az adatépítő (tools/data/us/build-realkeys.mjs), ezért a két oldal nem térhet el.
 */
const SUFFIX = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v', 'md', 'phd', 'esq', 'dds', 'cpa']);
/** Gyakori becenevek és alakváltozatok a teljes keresztnévhez. */
const NICK: Record<string, string> = {
  bill: 'william', billy: 'william', will: 'william', willie: 'william', liam: 'william', bob: 'robert', bobby: 'robert', rob: 'robert', robbie: 'robert', bert: 'robert',
  jim: 'james', jimmy: 'james', jamie: 'james', mike: 'michael', mick: 'michael', mickey: 'michael', dick: 'richard', rick: 'richard', ricky: 'richard', rich: 'richard',
  tom: 'thomas', tommy: 'thomas', joe: 'joseph', joey: 'joseph', jack: 'john', johnny: 'john', jon: 'john', chuck: 'charles', charlie: 'charles', chas: 'charles',
  dave: 'david', davey: 'david', dan: 'daniel', danny: 'daniel', ben: 'benjamin', benny: 'benjamin', ted: 'edward', ed: 'edward', eddie: 'edward', ned: 'edward', teddy: 'edward',
  steve: 'steven', stephen: 'steven', stevie: 'steven', chris: 'christopher', kit: 'christopher', tony: 'anthony', andy: 'andrew', drew: 'andrew', matt: 'matthew', pat: 'patrick',
  pete: 'peter', greg: 'gregory', jeff: 'jeffrey', geoff: 'jeffrey', geoffrey: 'jeffrey', ken: 'kenneth', kenny: 'kenneth', ron: 'ronald', ronnie: 'ronald', don: 'donald', donnie: 'donald',
  larry: 'lawrence', laurence: 'lawrence', jerry: 'gerald', gerry: 'gerald', tim: 'timothy', timmy: 'timothy', sam: 'samuel', sammy: 'samuel', nick: 'nicholas', nicolas: 'nicholas',
  alex: 'alexander', al: 'albert', fred: 'frederick', freddie: 'frederick', frank: 'francis', hank: 'henry', harry: 'henry', hal: 'henry', walt: 'walter', wally: 'walter',
  ray: 'raymond', phil: 'philip', phillip: 'philip', doug: 'douglas', gene: 'eugene', gus: 'august', lou: 'louis', lewis: 'louis', marty: 'martin', mitch: 'mitchell', nate: 'nathan',
  josh: 'joshua', zach: 'zachary', zack: 'zachary', jake: 'jacob', vince: 'vincent', vinny: 'vincent', russ: 'russell', stan: 'stanley', len: 'leonard', leo: 'leonard',
  liz: 'elizabeth', beth: 'elizabeth', betty: 'elizabeth', betsy: 'elizabeth', eliza: 'elizabeth', lisa: 'elizabeth', libby: 'elizabeth', kate: 'katherine', kathy: 'katherine', katie: 'katherine',
  catherine: 'katherine', kathryn: 'katherine', cathy: 'katherine', kay: 'katherine', kathleen: 'katherine', sue: 'susan', susie: 'susan', suzanne: 'susan', peggy: 'margaret', maggie: 'margaret',
  meg: 'margaret', marge: 'margaret', debbie: 'deborah', deb: 'deborah', debra: 'deborah', barb: 'barbara', patty: 'patricia', patsy: 'patricia', trish: 'patricia', tricia: 'patricia',
  jen: 'jennifer', jenny: 'jennifer', jess: 'jessica', jessie: 'jessica', becky: 'rebecca', becca: 'rebecca', cindy: 'cynthia', sandy: 'sandra', vicky: 'victoria', vicki: 'victoria',
  tina: 'christina', christy: 'christina', kristin: 'christine', nan: 'nancy', terri: 'theresa', terry: 'theresa', teresa: 'theresa', tess: 'theresa',
  abby: 'abigail', gail: 'abigail', mandy: 'amanda', angie: 'angela', annie: 'anne', ann: 'anne', anna: 'anne', carrie: 'caroline', carol: 'caroline', carolyn: 'caroline',
  dot: 'dorothy', dottie: 'dorothy', ellie: 'eleanor', nell: 'eleanor', nora: 'eleanor', ginny: 'virginia', jan: 'janet', judy: 'judith', jude: 'judith', kim: 'kimberly',
  lynn: 'linda', lindy: 'linda', mel: 'melissa', missy: 'melissa', pam: 'pamela', steph: 'stephanie', val: 'valerie', wendy: 'gwendolyn', gwen: 'gwendolyn',
};
/** Ékezetek és nem betű karakterek eltávolítása, kisbetűsítés. */
const fold = (s: string): string => (PLAIN.test(s) ? s.toLowerCase() : s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z\s'-]/g, ' '));
/** Csak ékezet nélküli latin betűből, szóközből, kötőjelből és aposztrófból álló név: nincs mit eltávolítani belőle (a sorsolt nevek túlnyomó része). */
const PLAIN = /^[A-Za-z '-]*$/;

/** A név minden szava kisbetűsen, ékezet nélkül, az eredeti sorrendben (a magyar névsorrendű nevek teljes egyezéséhez, ahol az első és az utolsó szó nem a kereszt- és a vezetéknév). */
export function nameFull(name: string): string { return fold(name).trim().split(/\s+/).join(' '); }
/** A név összehasonlító kulcsa ('' ha a névből nem képezhető: egyetlen szó, üres). */
export function nameKey(name: string): string {
  // „Vezetéknév, Keresztnév” alak megfordítása; zárójeles és idézőjeles becenevek elhagyása
  let s = name.replace(/\(.*?\)|".*?"|“.*?”/g, ' ');
  const c = s.indexOf(','); if (c > 0) { const tail = fold(s.slice(c + 1)).trim().split(/\s+/)[0]; if (!SUFFIX.has(tail)) s = s.slice(c + 1) + ' ' + s.slice(0, c); else s = s.slice(0, c); }
  const parts = fold(s).split(/\s+/).map((p) => p.replace(/^['-]+|['-]+$/g, '')).filter((p) => p.length > 0 && !SUFFIX.has(p));
  if (parts.length < 2) return '';
  let given = parts[0];
  // kezdőbetűvel kezdődő név („J. Edgar Kovács”): az első kiírt keresztnév számít
  for (let i = 0; i < parts.length - 1; i++) if (parts[i].length > 1) { given = parts[i]; break; }
  const sur = parts[parts.length - 1].replace(/['-]/g, '');
  return (NICK[given] ?? given) + ' ' + sur;
}
