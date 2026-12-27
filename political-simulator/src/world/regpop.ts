/** Tartományok lakossága ezer főben, népszámlálási adatok kerekítve. A program csak az arányokat használja:
 *  az országos összeg az országadatokból jön. Ami itt nincs, azt a városok és a terület alapján becsli.
 *  Forrásév: USA 2020 (képviselői helyek elosztása), CAN 2021, AUS 2021, BRA 2022, IND 2011, JPN 2020,
 *  DEU, FRA, ITA, ESP, POL, AUT 2021–2023, CZE, SVK 2021. */
const p = (s: string): Record<string, number> => Object.fromEntries(s.trim().split(/\s*;\s*/).filter(Boolean).map((x) => { const i = x.lastIndexOf(' '); return [x.slice(0, i), +x.slice(i + 1)]; }));
const pre = (c: string, s: string): Record<string, number> => Object.fromEntries(s.trim().split(/\s+/).map((x) => { const [a, b] = x.split(':'); return [c + a, +b]; }));
export const REG_POP: Record<string, Record<string, number>> = {
  USA: pre('US-', 'AK:733 AL:5024 AR:3012 AZ:7152 CA:39538 CO:5774 CT:3606 DC:690 DE:990 FL:21538 GA:10712 HI:1455 IA:3190 ID:1839 IL:12813 IN:6786 KS:2938 KY:4506 LA:4658 MA:7030 MD:6177 ME:1362 MI:10077 MN:5706 MO:6155 MS:2961 MT:1084 NC:10439 ND:779 NE:1962 NH:1378 NJ:9289 NM:2118 NV:3105 NY:20201 OH:11799 OK:3959 OR:4237 PA:13003 RI:1097 SC:5118 SD:887 TN:6911 TX:29146 UT:3272 VA:8631 VT:643 WA:7705 WI:5894 WV:1794 WY:577'),
  DEU: pre('DE-', 'BB:2580 BE:3780 BW:11340 BY:13440 HB:690 HE:6420 HH:1910 MV:1630 NI:8160 NW:18190 RP:4170 SH:2970 SL:990 SN:4090 ST:2180 TH:2120'),
  FRA: p("FRA:Auvergne-Rhône-Alpes 8200; FRA:Bourgogne-Franche-Comté 2790; FRA:Bretagne 3450; FRA:Centre-Val de Loire 2570; FRA:Corse 355; FRA:Grand Est 5560; FRA:Guadeloupe 380; FRA:Guyane française 292; FRA:Hauts-de-France 5980; FRA:Martinique 355; FRA:Mayotte 310; FRA:Normandie 3330; FRA:Nouvelle-Aquitaine 6110; FRA:Occitanie 6080; FRA:Pays de la Loire 3890; FRA:Provence-Alpes-Côte-d'Azur 5200; FRA:Réunion 885; FRA:Île-de-France 12360"),
  ITA: p("ITA:Abruzzo 1270; ITA:Apulia 3900; ITA:Basilicata 535; ITA:Calabria 1840; ITA:Campania 5600; ITA:Emilia-Romagna 4450; ITA:Friuli-Venezia Giulia 1195; ITA:Lazio 5715; ITA:Liguria 1508; ITA:Lombardia 9990; ITA:Marche 1484; ITA:Molise 290; ITA:Piemonte 4250; ITA:Sardegna 1575; ITA:Sicily 4810; ITA:Toscana 3660; ITA:Trentino-Alto Adige 1080; ITA:Umbria 855; ITA:Valle d'Aosta 123; ITA:Veneto 4850"),
  ESP: p('ESP:Andalucía 8580; ESP:Aragón 1345; ESP:Asturias 1005; ESP:Canary Is. 2210; ESP:Cantabria 589; ESP:Castilla y León 2385; ESP:Castilla-La Mancha 2085; ESP:Cataluña 7900; ESP:Ceuta 83; ESP:Extremadura 1055; ESP:Foral de Navarra 672; ESP:Galicia 2700; ESP:Islas Baleares 1210; ESP:La Rioja 322; ESP:Madrid 6870; ESP:Melilla 86; ESP:Murcia 1550; ESP:País Vasco 2215; ESP:Valenciana 5215'),
  POL: pre('PL-', 'DS:2900 KP:2020 LB:985 LD:2395 LU:2040 MA:3430 MZ:5510 OP:950 PD:1150 PK:2085 PM:2360 SK:1190 SL:4375 WN:1375 WP:3500 ZP:1650'),
  CAN: pre('CA-', 'AB:4263 BC:5001 MB:1342 NB:776 NL:511 NS:969 NT:41 NU:37 ON:14224 PE:154 QC:8502 SK:1133 YT:40'),
  AUS: { ...pre('AU-', 'ACT:454 NSW:8072 NT:233 QLD:5156 SA:1782 TAS:558 VIC:6504 WA:2660'), 'AUS+00?': 0.02, 'AUS-1932': 0.3 },
  BRA: pre('BR-', 'AC:830 AL:3128 AM:3942 AP:734 BA:14142 CE:8795 DF:2817 ES:3834 GO:7056 MA:6777 MG:20539 MS:2757 MT:3659 PA:8121 PB:3975 PE:9059 PI:3271 PR:11444 RJ:16055 RN:3303 RO:1581 RR:637 RS:10883 SC:7610 SE:2210 SP:44411 TO:1511'),
  IND: { ...pre('IN-', 'AN:381 AP:49387 AR:1384 AS:31206 BR:104099 CH:1055 CT:25545 DH:586 DL:16788 GA:1459 GJ:60440 HP:6865 HR:25351 JH:32988 JK:12267 KA:61095 KL:33406 LA:274 LD:64 MH:112374 ML:2967 MN:2856 MP:72627 MZ:1097 NL:1979 OR:41974 PB:27743 PY:1248 RJ:68548 SK:611 TG:35004 TN:72147 TR:3674 UP:199812 UT:10086 WB:91276'), 'KAS+00?': 0.1 },
  JPN: pre('JP-', '01:5225 02:1238 03:1211 04:2302 05:960 06:1068 07:1833 08:2867 09:1933 10:1939 11:7345 12:6284 13:14048 14:9237 15:2201 16:1035 17:1133 18:767 19:810 20:2048 21:1979 22:3633 23:7542 24:1770 25:1414 26:2578 27:8838 28:5465 29:1324 30:923 31:553 32:671 33:1888 34:2800 35:1342 36:720 37:950 38:1335 39:692 40:5135 41:811 42:1312 43:1738 44:1124 45:1070 46:1588 47:1467'),
  AUT: pre('AT-', '1:301 2:569 3:1719 4:1523 5:569 6:1265 7:771 8:406 9:1983'),
  CZE: pre('CZ-', 'JC:631 JM:1197 KA:279 KR:542 LI:437 MO:1178 OL:623 PA:514 PL:578 PR:1301 ST:1415 US:799 VY:504 ZL:572'),
  SVK: pre('SK-', 'BC:626 BL:719 KI:782 NI:678 PV:809 TA:566 TC:577 ZI:692'),
};
/** Egyéni körzetek dokumentált elosztása: az Egyesült Államok képviselőházi helyei a 2020-as népszámlálás után (összesen 435). */
export const REG_SEATS: Record<string, Record<string, number>> = {
  USA: pre('US-', 'AK:1 AL:7 AR:4 AZ:9 CA:52 CO:8 CT:5 DC:0 DE:1 FL:28 GA:14 HI:2 IA:4 ID:2 IL:17 IN:9 KS:4 KY:6 LA:6 MA:9 MD:8 ME:2 MI:13 MN:8 MO:8 MS:4 MT:2 NC:14 ND:1 NE:3 NH:2 NJ:12 NM:3 NV:4 NY:26 OH:15 OK:5 OR:6 PA:17 RI:2 SC:7 SD:1 TN:9 TX:38 UT:4 VA:11 VT:1 WA:10 WI:8 WV:2 WY:1'),
};
/** hibás térképi nevek javítása */
export const REG_NAME: Record<string, string> = { 'AU-NSW': 'New South Wales', 'AUS+00?': 'Macquarie Island', 'KAS+00?': 'Siachen' };
