# Corrections after verification, each read in the named page revision.  wp:<id> = https://en.wikipedia.org/w/index.php?oldid=<id>
# DROP geoid -> [(source kind, name pattern, start)]   statement not used, because a dated page contradicts it
# HOLD (geoid, day) -> holder documented by hand        SETU (geoid, day) -> (former value, source of the doubt, former source): holder not documented
DROP={'4807000':[('WD','Evelyn','')],'0639486':[('WD','Johnson','')],'0807850':[('WL','Suzanne Jones','')]}                                       # wp:1393792873 and wp:1394007680: mayor 1990-1994 and 2002-2005
HOLD={
 ('4807000','2001-01-21'):dict(name='David Moore',since='1994',ssrc='WL',src='WL:Beaumont, Texas@1393792873',other=[('Evelyn Lord','WD:Q128282#P39/Q131624133')]),
 ('3445990','2009-01-21'):dict(name='Pamela M. Brightbill',src='ART:Gerard Scharfenberger@1378335060 (deputy mayor in 2009) + SNAP:Middletown Township, New Jersey@301781513 (2009-07-13)',n=1,since='2009',ssrc='SNAP',sg='d',grade='d',flags=['one_year_term_of_the_calendar_year'],other=[('Gerard P. Scharfenberger','SNAP:Middletown Township, New Jersey@264161617 (2009-01-15)')]),
 ('0616532','2017-01-21'):dict(name='Katrina Foley',link='Katrina Foley',since='2016-12-13',ssrc='BIO',n=2,src='BIO:Katrina Foley@1393339650 | SNAP:Costa Mesa, California@760586818 (2017-01-17)',other=[('John Stephens','P27:stage/local-officials/cities_50k_mayors.csv#0616532')]),
 ('0602252','2017-01-21'):dict(name='Sean Wright',since='2016',ssrc='WL',n=2,src='WL:Antioch, California@1393803920 | SNAP:Antioch, California@781003271 (2017-05-18)',other=[('Wade Harper','SNAP:Antioch, California@759900173 (2017-01-13); the list ends his term in 2016')]),
 ('0651182','2017-01-21'):dict(name='Kevin Muldoon',since='2016',ssrc='WL',n=2,src='WL:List of mayors of Newport Beach, California@1390807540 | SNAP:Newport Beach, California@781532454 (2017-05-21)',other=[('Diane B. Dixon','SNAP:Newport Beach, California@760590672 (2017-01-17); the list gives 2015-2016')]),
 ('0602462','2025-01-21'):dict(name='Michael Cao',since='2024',ssrc='WL',src='WL:Arcadia, California@1393804476',other=[('April Verlato','SNAP:Arcadia, California@1269046289 (2025-01-12); the list gives 2023-2024')]),
 ('3476070','2017-01-21'):dict(name='Anthony Fanucci',since='2017',ssrc='SNAP',sg='d',grade='d',src='SNAP:Vineland, New Jersey@792975553 (2017-07-29, term ends 2020-12-31) + 1389887111 (third term in 2025)',flags=['four_year_term_read_back'],other=[('Ruben Bermudez','SNAP:Vineland, New Jersey@757744054 (2017-01-01, term ends 2016-12-31)')]),
 ('3476070','2021-01-21'):dict(name='Anthony Fanucci',since='2017',ssrc='SNAP',sg='d',src='SNAP:Vineland, New Jersey@999204433 (2021-01-09) + 1389887111 (third term in 2025, ends 2028-12-31)'),
 ('3476070','2025-01-21'):dict(name='Anthony Fanucci',since='2017',ssrc='SNAP',sg='d',src='SNAP:Vineland, New Jersey@1269863269 (2025-01-16) + 1389887111 (third term in 2025, ends 2028-12-31)'),
 ('3433300','2017-01-21'):dict(name='Theresa Berger',party='D',psrc='SNAP',since='2017',ssrc='SNAP',sg='d',grade='d',src='SNAP:Howell Township, New Jersey@789233550 (2017-07-06, term ends 2020-12-31)',flags=['four_year_term_read_back'],other=[('William Gotto','SNAP:Howell Township, New Jersey@759179121 (2017-01-09, term ends 2016-12-31)')]),
 ('4829336','2021-01-21'):dict(name='Josh Schroeder',since='2020',ssrc='ART',n=2,src='ART:Georgetown, Texas@1388757823 (elected 2020) | SNAP:Georgetown, Texas@1021947203 (2021-05-07)',other=[('Dale Ross','SNAP:Georgetown, Texas@1001889030 (2021-01-21)')]),
 ('0639486','2025-01-21'):dict(name='Steve Manos',since='2024',ssrc='BIO',n=2,src='BIO:Natasha Johnson@1388014124 (successor in 2024) | SNAP:Lake Elsinore, California@1268782895 (2025-01-11)',other=[('Natasha Johnson','WD:Q948102#P39/Q136304925')]),
 ('0807850','2017-01-21'):dict(name='Suzanne Jones',link='',since='2015',ssrc='WL',n=2,src='WL:List of mayors of Boulder, Colorado@1381006138 (from about 2015) | SNAP:Boulder, Colorado@759927538 (2017-01-13) + 782419449 (2017-05-26)'),
}
SETU={
 ('0655282','2017-01-21'):('Patrick Burt','one-year terms end in January; the city article of 2017-05-31 (wp:783109369) still names the mayor of 2016, so it was not updated','WD:Q47265#P39/Q111355557'),
 ('0655282','2021-01-21'):('Adrian Fine','SNAP:Palo Alto, California@999927215 (2021-01-12) names Adrian Fine, @1007649533 (2021-02-19) names Tom DuBois; day of the handover not documented','WD:Q47265#P6/Q94896109'),
 ('0639248','2017-01-21'):('Laurie Davies','BIO:Laurie Davies (politician)@1390155360 (mayor in 2016 and 2020 only); the city article of 2017-01-17 and 2017-05-10 may not have been updated','SNAP:Laguna Niguel, California@760588399 (2017-01-17)'),
 ('4820092','2021-01-21'):('Curtistene McCowan','WL:DeSoto, Texas@1388970828 (term 2016-2020; successor 2021, no day)','SNAP:DeSoto, Texas@996580412 (2020-12-27)'),
 ('0650076','2009-01-21'):('Kelly Seyarto','BIO:Kelly Seyarto@1392286168 (mayor 2000, 2003, 2006, 2019 only)','WD:Q838787#P39/Q102428707'),
 ('0650076','2017-01-21'):('Kelly Seyarto','BIO:Kelly Seyarto@1392286168 (mayor 2000, 2003, 2006, 2019 only)','WD:Q838787#P39/Q102428707'),
 ('0650076','2001-01-21'):('Kelly Seyarto','BIO:Kelly Seyarto@1392286168 (selected mayor in 2000; end not documented)','WD:Q838787#P39/Q102428707'),
 ('5566000','2009-01-21'):('Tom Friedel','WL:List of mayors of Racine, Wisconsin@1286770650 (the elected mayor left office in January 2009, no day; interim mayor from 2009-01-30)','SNAP:Racine, Wisconsin (2009-02)'),
 ('3656000','2017-01-21'):('Joseph Saladino','SNAP:Oyster Bay, New York@760564294 (2017-01-17) names John Venditto; whether he was still in office on the day is not documented','BIO:Joseph Saladino@1390287597 (since 2017-01-31)'),
 ('0639486','2017-01-21'):('Natasha Johnson','SNAP:Lake Elsinore, California 2017-01-17 names Steve Manos, 779740181 (2017-05-10) Robert Magee; BIO:Natasha Johnson@1388014124 gives 2014-2015, 2018-2019, 2023-2024','WD:Q948102#P39/Q136304925'),
 ('0639248','2021-01-21'):('Laurie Davies','ART:Laurie Davies (politician)@1390155360 (in the State Assembly since 2020-12-07, council until 2020)','SNAP:Laguna Niguel, California@1001893900 (2021-01-21)'),
 ('4876000','2025-01-21'):('Hanan Jones','SNAP:Waco, Texas@1270319096 (2025-01-19, no mayor named); no second page gives the name','WL:List of mayors of Waco, Texas@1364484607'),
 ('0644574','2017-01-21'):('Jose Solache','BIO:Jose Solache@1391026259 (one-year terms, served intermittently)','WD:Q849619#P39/Q131368891'),
 ('0644574','2021-01-21'):('Jose Solache','BIO:Jose Solache@1391026259 (one-year terms, served intermittently)','WD:Q849619#P39/Q131368891'),
}
PARTYFIX={('3977000','2001-01-21'):('D','BIO:Carty Finkbeiner@1392568952')}
FLAGADD={('3611000','2025-01-21'):['acting','listed_as_mayor_by_the_city']}   # wp:1376550942 status acting 2024-10-15 to 2025-12-31; wp:1384540546
# same person as in the pack: the article names both the town's office and the state legislative seat (Bloomfield: town, office and district)
KEYFIX={'Q42839309':'x5cc2a857','Q7349815':'xc6ec0b95','Q124286102':'x91d9eb32','m3445990-gerard-p-scharfenberger':'x985968d3','m3454705-owen-henry':'x4c85a73d','Q106588872':'x2768f019'}
