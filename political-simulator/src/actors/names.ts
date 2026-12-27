/** Kitalált nevek készlete kultúrkörönként. Ismert valós politikusok névalakjai ki vannak zárva. */
import type { Rng } from '../core/rng.ts';

const s = (x: string) => x.split(' ');
interface Pool { m: string[]; f: string[]; l: string[]; order: 'east' | 'west'; fem?: (l: string) => string }
const POOLS: Record<string, Pool> = {
  hu: { order: 'east', m: s('Ádám András Attila Balázs Barnabás Bence Bertalan Csaba Dániel Dénes Domonkos Endre Ernő Ferenc Gábor Gellért Gergő György Gyula Imre István János József Kálmán Károly Kornél Kristóf Lajos László Levente Lőrinc Márton Mátyás Miklós Norbert Ottó Pál Richárd Róbert Sándor Szabolcs Tamás Tibor Vilmos Zoltán Zsombor'), f: s('Ágota Anikó Anna Beáta Boglárka Borbála Cecília Dorottya Edina Emese Enikő Erika Eszter Etelka Fanni Flóra Gabriella Hajnalka Ildikó Ilona Johanna Judit Júlia Kata Kinga Klaudia Krisztina Lilla Luca Magdolna Margit Mária Mónika Nóra Orsolya Petra Piroska Réka Rita Sára Szilvia Tímea Vera Veronika Viola Zsófia'), l: s('Abonyi Almási Aradi Babarczy Bakonyi Balla Bánki Baráth Benkő Berényi Bihari Bodnár Bokros Bornemisza Czinege Csorba Dallos Darvas Demeter Dobai Egri Erdélyi Fábri Farkasdi Fehérvári Fenyvesi Galambos Gerencsér Gönczi Halmos Harsányi Hegyi Hernádi Horányi Ihász Jánosházi Kárpáti Kende Keresztes Kelemenfi Kocsány Komlósi Kőszegi Kuthy Ladányi Lakatosi Lendvai Lévai Lukácsy Márkus Mészöly Mihályfi Mohácsi Nádasi Nemesi Ormos Palotai Pálfy Perényi Petényi Pilinszky Radnai Rákosfalvi Rédei Regős Sárosi Selmeczi Somlai Somogyvári Szalontai Szendrői Szentirmai Szilas Tarján Telegdi Temesi Torday Tolnay Újhelyi Vadász Várkonyi Vértesi Viczián Zólyomi Zsolnay') },
  de: { order: 'west', m: s('Andreas Bernd Christian Dieter Florian Georg Hannes Jens Karsten Lukas Matthias Niklas Rainer Stefan Tobias Uwe'), f: s('Anke Birgit Carola Dagmar Elke Franziska Heike Ingrid Jana Katrin Leonie Monika Petra Sabine Tanja Ulrike'), l: s('Ahlers Baumgart Brandner Dorn Eichhorst Falkner Gerstner Hallbauer Kessling Lindauer Mohrmann Oberdorf Rehfeld Steinmann Thalberg Wendland') },
  en: { order: 'west', m: s('Adam Colin Daniel Edward George Harry Ian Jack Kenneth Liam Martin Neil Oliver Patrick Simon Thomas'), f: s('Abigail Beth Charlotte Diana Eleanor Fiona Grace Hannah Joanna Katherine Lucy Megan Naomi Rachel Sophie Victoria'), l: s('Ashcombe Barrowby Calloway Denholm Ellery Fairburn Garrick Hollis Kingsley Langford Merriton Norwell Pemberley Radford Stanfield Whitlock') },
  fr: { order: 'west', m: s('Alain Bastien Cédric Didier Étienne Fabrice Guillaume Hugo Julien Laurent Mathieu Nicolas Olivier Pascal Rémi Thierry'), f: s('Agnès Brigitte Camille Delphine Élodie Florence Hélène Isabelle Juliette Laure Margaux Nathalie Pauline Sandrine Sylvie Valérie'), l: s('Aubertin Beaumesnil Chastain Delorme Escoffier Fontanel Garnerin Lambertier Marchandeau Montclar Perrachon Rochefeuille Sauvanet Tessier Valmorin Vernier') },
  es: { order: 'west', m: s('Alejandro Bruno Carlos Diego Emilio Fernando Gonzalo Hugo Javier Leandro Manuel Nicolás Óscar Rafael Sergio Tomás'), f: s('Adriana Beatriz Carmen Daniela Elena Gabriela Inés Jimena Laura Lucía Marta Natalia Paula Raquel Silvia Teresa'), l: s('Alcázar Barrientos Cifuentes Durango Esquivel Fuentes Galván Herrera Iriarte Lozano Montiel Navarrete Olivares Quintana Salcedo Villanueva') },
  it: { order: 'west', m: s('Alberto Bruno Claudio Davide Enrico Fabio Gianni Lorenzo Marco Nicola Paolo Riccardo Sandro Tommaso Umberto Vittorio'), f: s('Alessandra Barbara Chiara Donatella Elisa Federica Giulia Ilaria Lucia Martina Nadia Ornella Paola Rosanna Silvana Valentina'), l: s('Albinoni Bellandi Carrara Dossena Fabrizi Gallerani Lombardini Marchetti Nardelli Orsatti Pellegrino Ravasi Serafini Tedeschi Valentini Zanardi') },
  sl: { order: 'west', m: s('Adam Bogdan Damir Filip Goran Ivan Jakub Karel Lubomir Marek Milan Pavel Radek Stanislav Tomaš Zoran'), f: s('Alena Bojana Dana Eva Hana Irena Jana Katarina Lenka Marta Nada Olga Renata Sofia Vesna Zuzana'), l: s('Adamek Belan Cerny Dolenc Havran Jelinek Kovar Lisak Marovic Novotny Ostrow Pavlik Ribar Sokol Tomic Zelenka') },
  ar: { order: 'west', m: s('Adel Basim Fadi Hassan Ibrahim Jamal Karim Mahmoud Nabil Omar Rashid Samir Tariq Walid Yusuf Ziad'), f: s('Amina Dalia Fatima Hana Iman Jamila Khadija Layla Maryam Nadia Rania Salma Samira Yasmin Zahra Zeinab'), l: s('Abbasi Barakat Darwish Fahmi Haddad Jaber Khoury Mansour Najjar Qasim Rahmani Saleh Shaheen Tamimi Yassin Zaydan') },
  as: { order: 'east', m: s('Akira Chen Daichi Haruto Hiro Jian Jun Kenji Lei Minh Ryo Satoshi Takumi Wei Yong Zhi'), f: s('Aiko Fang Hana Hui Jia Kaori Lan Linh Mei Naoko Ping Sakura Thu Xia Yuki Yun'), l: s('Araki Bao Cho Deng Fujita Han Hayashi Jiang Kang Liang Mori Nam Ogawa Shen Tan Yoon') },
  in: { order: 'west', m: s('Aditya Anil Arjun Deepak Gopal Harish Karan Manoj Nikhil Prakash Rahul Rohan Sanjay Suresh Varun Vikram'), f: s('Aarti Anjali Deepa Geeta Kavita Lakshmi Meera Neha Pooja Priya Radha Rekha Shreya Sunita Uma Vidya'), l: s('Acharya Bhatia Chaudhary Deshpande Goswami Iyer Joshi Kulkarni Malhotra Nair Pillai Rao Saxena Trivedi Varma Yadav') },
  af: { order: 'west', m: s('Abebe Chidi Desta Emeka Femi Jabari Kofi Kwame Lwazi Mandla Musa Nnamdi Okello Sekou Tendai Themba'), f: s('Abena Adaeze Amara Ayana Chipo Esi Fatou Imani Lerato Makena Naledi Ngozi Nia Thandi Wanjiru Zola'), l: s('Abara Boateng Chirwa Dlamini Ekwueme Gebre Kamara Kiptoo Mensah Moyo Ndlovu Nkosi Okafor Owusu Tembo Wekesa') },
};
const BY_COUNTRY: Record<string, string> = { HUN: 'hu', DEU: 'de', AUT: 'de', CHE: 'de', LIE: 'de', FRA: 'fr', BEL: 'fr', LUX: 'fr', MCO: 'fr', ITA: 'it', SMR: 'it', VAT: 'it', ESP: 'es', PRT: 'es', BRA: 'es', GBR: 'en', IRL: 'en', USA: 'en', CAN: 'en', AUS: 'en', NZL: 'en', IND: 'in', PAK: 'in', BGD: 'in', NPL: 'in', LKA: 'in' };
const BY_SUB: Record<string, string> = { 'Eastern Europe': 'sl', 'Southern Europe': 'sl', 'Northern Europe': 'de', 'Western Europe': 'de', 'Western Asia': 'ar', 'Northern Africa': 'ar', 'Eastern Asia': 'as', 'South-Eastern Asia': 'as', 'Southern Asia': 'in', 'Central Asia': 'sl', 'South America': 'es', 'Central America': 'es', Caribbean: 'es', 'Northern America': 'en' };
/** Valós, ismert közéleti szereplőkre emlékeztető névpárok kizárása. */
const BLOCK = new Set(['Demeter Márta', 'Lukácsy György', 'Kende Péter', 'Bokros Lajos', 'Farkasdi Gyula', 'Darvas József', 'Mihályfi Ernő', 'Erdélyi Mihály', 'Radnai Márk', 'Szendrői Márton']);

export function poolOf(country: string, sub = ''): string { return BY_COUNTRY[country] ?? BY_SUB[sub] ?? 'af'; }
export function makeName(r: Rng, pool: string, sex: 0 | 1, taken?: Set<string>): string {
  const p = POOLS[pool] ?? POOLS.en;
  for (let i = 0; i < 60; i++) {
    const g = r.pick(sex ? p.f : p.m), l = r.pick(p.l);
    const double = pool === 'hu' && r.bool(0.05) ? r.pick(p.l) + '-' : '';
    const n = p.order === 'east' ? `${double}${l} ${g}` : `${g} ${l}`;
    if (BLOCK.has(n) || taken?.has(n)) continue;
    taken?.add(n);
    return n;
  }
  return 'N. N.';
}
/** Vezetéknév kiemelése (címsorokhoz). */
export const surname = (n: string, pool = 'hu'): string => { const a = n.split(' '); return (POOLS[pool]?.order ?? 'east') === 'east' ? a[0] : a[a.length - 1]; };
