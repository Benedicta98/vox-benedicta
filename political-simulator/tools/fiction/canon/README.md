# Canon sheet — Riverdale fictional world module

Data: `riverdale-canon.json` in this directory (provenance record, kept unchanged). It is read only by `tools/fiction/cast-riverdale.mjs`, which writes `data/fiction/riverdale.json`;
the game never reads this directory. In the text below `F/…` paths and `canon.json` refer to the workshop in which the sheet was made; R-numbers refer to the design brief.

## Lead's revision (2026-12-31)
- **The hand-set trait numbers of the sheet (`traits.v`) are not used.** They show a halo bias: likeable characters are high on nearly everything (for example 0 values below 0.45 and 14 above
  0.55 in one profile, 0/13 and 0/12 in others), which would reserve outcomes by endowment.
- Every profile is derived instead from the sheet's **descriptors** through one common table, `DESC` in `cast-riverdale.mjs`: a descriptor changes 1 to 3 of the 14 traits by at most 0.30, and it
  means the same for everybody; value = 0.5 + sum of the deltas, limited to 0.10–0.90; a trait no descriptor touches stays 0.5. The table names no character.
- The script stops if a profile has more than 9 of 14 values above 0.55 or below 0.45, a mean outside 0.40–0.62, or if a trait's mean over the cast is outside 0.42–0.60.
  A single character is never adjusted. The first version of the table passed all checks; no entry was changed afterwards.
- A character without descriptors has an empty trait string; the opening state draws the profile with the formula used for every child in the model.
- The numbers are assumptions of the model, also where the descriptors have a source. The descriptors themselves are not shipped in the data file.
- Not carried from the sheet: the character who is dead at the opening, formal names and birth surnames, the firm whose name plays on a real brand, the negative tie between two minors,
  and the strengths of parent and sibling links where at least one side is a minor (these start with the common family default). Between two adults the sheet's strength is the opening tie,
  also when it is negative: that is an adult rivalry of the opening situation.
Wikipedia was reachable, with many HTTP 429 answers. All text is in the author's own words: no sentences, dialogue or plot copied.
Marks: `series` = the cited article says it (series or comics); `[A]` / `assumption` = set by this sheet; `unverified` = general knowledge, not in the articles read.

## 0. What designers need first
- 33 entries: 32 possible agents (6 or more optional, see 1.3) and one dead character who must not be an agent.
- Proposed anchor: **2016-09-01**, start of the teenagers' tenth grade. No article read gives a calendar year.
- Birth years: teenagers 2001, parents about 1975, older generation 1938-1958. On 2027-01-01 the teenagers are 25 and most parents 51.
- Proposed host: **Rockland County, New York (36087)**: the only county name any article ties to the series.
- Name guard: none of the carried names equals a real person's key. The only hit was "Charles Smith", who is not carried.
- All numbers (traits, wealth bands, tie strengths, employees, population) are assumptions.

## 1. Characters
### 1.1 Table
w = wealth band [A]: 1 poor, 2 modest, 3 middle, 4 comfortable, 5 rich. "born" is always [A]. Minor = under 18 at the anchor.

| id | name (formal) | sex | gen | born | minor | where | role at the opening | w | sources |
|---|---|---|---|---|---|---|---|---|---|
| archie | Archie Andrews (Archibald Andrews) | M | teen | 2001 | yes | town | pupil, Riverdale High School, 10th grade | 3 | S1 S2 S3 |
| betty | Betty Cooper (Elizabeth Cooper) | F | teen | 2001 | yes | town | pupil, Riverdale High School, 10th grade | 4 | S1 S2 S9 |
| veronica | Veronica Lodge (Veronica Cecilia Lodge) | F | teen | 2001 | yes | town | pupil, Riverdale High School, 10th grade (new in town) | 4 | S1 S2 |
| jughead | Jughead Jones (Forsythe Pendleton Jones III) | M | teen | 2001 | yes | town | pupil, Riverdale High School, 10th grade | 1 | S1 S2 S11 |
| cheryl | Cheryl Blossom (Cheryl Marjorie Blossom) | F | teen | 2001 | yes | town | pupil, Riverdale High School, 10th grade; head of the cheerleading squad | 5 | S1 S2 S12 |
| toni | Toni Topaz (Antoinette Topaz) | F | teen | 2001 | yes | town | pupil, Southside High School, 10th grade | 1 | S1 S2 |
| kevin | Kevin Keller | M | teen | 2001 | yes | town | pupil, Riverdale High School, 10th grade | 3 | S1 S2 S3 |
| reggie | Reggie Mantle (Reginald Mantle) | M | teen | 2001 | yes | town | pupil, Riverdale High School, 10th grade; football player | 4 | S1 S2 S15 |
| josie | Josie McCoy (Josephine McCoy) | F | teen | 2001 | yes | town | pupil, Riverdale High School, 10th grade; singer in a school band | 4 | S1 S2 |
| polly | Polly Cooper | F | teen | 1999 | yes | town | pupil (elder sister of Betty) | 4 | S2 S3 |
| jellybean | Jellybean Jones (Forsythia Jellybean Jones) | F | teen | 2006 | yes | away | child, lives with her mother in Toledo, Ohio | 1 | S2 S3 S11 |
| fred | Fred Andrews (Frederick Arthur Andrews) | M | parent | 1975 |  | town | owner and foreman of Andrews Construction | 3 | S1 S2 S3 |
| mary | Mary Andrews (Mary Maiden) | F | parent | 1975 |  | away | lawyer in Chicago; married to Fred but living apart | 4 | S2 S3 |
| hal | Hal Cooper | M | parent | 1974 |  | town | owner of the newspaper The Riverdale Register | 4 | S2 S3 |
| alice | Alice Cooper (Alice Susanna Cooper (née Smith)) | F | parent | 1975 |  | town | journalist, editor and co-owner of The Riverdale Register | 4 | S1 S2 S3 |
| hiram | Hiram Lodge | M | parent | 1974 |  | away | head of Lodge Industries, in New York | 5 | S1 S2 S14 |
| hermione | Hermione Lodge (Hermione Apollonia Lodge (née Gomez)) | F | parent | 1975 |  | town | recently returned to her home town; waits tables at Pop's, with a link to Andrews Construction | 4 | S1 S2 S3 |
| fp | FP Jones (Forsythe Pendleton Jones II) | M | parent | 1975 |  | town | irregular work; former partner in Andrews Construction | 1 | S1 S2 S3 |
| gladys | Gladys Jones | F | parent | 1976 |  | away | lives in Toledo, Ohio, with the younger child; separated from FP | 1 | S2 S4 |
| clifford | Clifford Blossom | M | parent | 1974 |  | town | owner of the family maple syrup company | 5 | S2 S3 S12 |
| penelope | Penelope Blossom | F | parent | 1975 |  | town | lady of the Blossom household | 5 | S2 S3 |
| tomk | Tom Keller | M | parent | 1975 |  | town | sheriff of Riverdale (module: police chief) | 3 | S1 S2 S3 |
| sierra | Sierra McCoy | F | parent | 1975 |  | town | mayor of Riverdale | 4 | S2 S3 |
| myles | Myles McCoy | M | parent | 1973 |  | away | musician, mostly absent from town | 3 | S2 S3 |
| marty | Marty Mantle | M | parent | 1975 |  | town | car dealer, owner of the family dealership | 4 | S2 S4 |
| frank | Frank Andrews | M | parent | 1978 |  | away | younger brother of Fred, not in town; occupation in the opening situation unknown [A] | 2 | S2 |
| pop | Pop Tate (Terry Tate) | M | older | 1948 |  | town | owner and manager of Pop's diner | 3 | S2 S7 |
| tabitha | Tabitha Tate | F | teen | 2000 | yes | away | granddaughter of Pop Tate, lives elsewhere; role in the opening situation unknown [A] | 3 | S1 S2 |
| rose | Rose Blossom (Roseanne Blossom) | F | older | 1938 |  | town | matriarch of the Blossom family | 5 | S2 S3 |
| fpsr | Forsythe Jones Sr. (Forsythe Pendleton Jones I) | M | older | 1947 |  | away | father of FP, estranged, whereabouts unknown [A] | 2 | S2 S4 |
| weatherbee | Waldo Weatherbee | M | older | 1958 |  | town | principal of Riverdale High School | 4 | S2 S3 S6 |
| clayton | Floyd Clayton | M | parent | 1970 |  | town | teacher and football coach, Riverdale High School | 3 | S2 S3 |
| jason | Jason Blossom | M | teen | 2001 | yes | dead | no longer alive when the series opens; never an agent; circumstances excluded | 5 | S2 S3 |

Temperament in the opening situation (own words) and notes:

- **Archie Andrews** (partly): earnest, protective, impulsive, physically active, musical, torn between competing interests, loyal to friends
- **Betty Cooper** (partly): studious, considerate, persistent, inquisitive, perfectionist, self-critical, principled. Note: more driven in the series than in the comics
- **Veronica Lodge** (partly): ambitious, self-assured, sociable, quick-witted, style-conscious, wants to become a better person, strong-willed
- **Jughead Jones** (partly): observant, sardonic, reflective, literary, loner, sceptical of authority, loyal to a few
- **Cheryl Blossom** (partly): commanding, sharp-tongued, proud, theatrical, wilful, guarded, vulnerable beneath the surface
- **Toni Topaz** (unverified): frank, warm, independent, supportive, attached to her community, resilient, practical. Note: first appears in season 2; school grade in the opening situation is inferred
- **Kevin Keller** (partly): witty, sociable, fond of theatre, open, loyal friend, sometimes reckless
- **Reggie Mantle** (partly): competitive, boastful, prankster, athletic, bold, status-conscious, capable of friendship despite rivalry
- **Josie McCoy** (partly): determined, disciplined, proud, musical, perfectionist, stage-confident
- **Polly Cooper** (unverified): gentle, trusting, idealistic. Note: series material on her is almost only plot (excluded); profile is thin
- **Jellybean Jones** (unverified): no profile. Note: younger sister; birth year assumed
- **Fred Andrews** (unverified): fair, patient, hard-working, devoted father, rooted in the town, forgiving, plain-spoken
- **Mary Andrews** (unverified): level-headed, professional, caring, independent, direct. Note: the family tree gives her birth surname as "Maiden", which may be a placeholder: do not display. Season 1 article: separated; list article: ex-wife
- **Hal Cooper** (unverified): reserved, controlling, concerned with appearances, secretive, conventional. Note: surface temperament only; later plot excluded
- **Alice Cooper** (partly): tenacious, controlling, outspoken, inquisitive, image-conscious, protective, rose from the Southside. Note: the name is also the stage name of a real musician
- **Hiram Lodge** (partly): calculating, domineering, charming, ambitious, possessive about family, patient planner, ruthless in business. Note: why he is absent in the opening situation is excluded; the module says only that he lives and works in New York
- **Hermione Lodge** (unverified): adaptable, poised, pragmatic, socially skilled, protective, ambivalent about family loyalties
- **FP Jones** (unverified): rough-edged, streetwise, proud, remorseful father, loyal to his circle, unsteady, protective. Note: gang role and drinking excluded
- **Gladys Jones** (unverified): tough, self-reliant, shrewd
- **Clifford Blossom** (unverified): cold, patriarchal, proud of lineage, secretive, domineering
- **Penelope Blossom** (unverified): severe, haughty, resentful, strategic, status-conscious
- **Tom Keller** (unverified): dutiful, steady, conventional, reserved, caring father
- **Sierra McCoy** (unverified): composed, ambitious for her daughter, politically astute, image-aware, supportive mother. Note: party never stated in the articles read
- **Myles McCoy** (unverified): demanding, devoted to music, hard to please
- **Marty Mantle** (unverified): hard, competitive, demanding father, sales-minded. Note: first seen in season 3; taken as unchanged in the opening situation (assumption)
- **Frank Andrews** (unverified): restless, practical. Note: introduced in season 4; optional
- **Pop Tate** (partly): kindly, good listener, steadfast, generous, attached to tradition, modest. Note: the first name comes from the comics, not from the series
- **Tabitha Tate** (partly): ambitious, entrepreneurial, level-headed, kind, organised. Note: introduced in season 5; optional; birth year is only a guess within the cohort
- **Rose Blossom** (unverified): frank, imperious, perceptive, eccentric
- **Forsythe Jones Sr.** (unverified): stern. Note: optional; may be left out of the agents
- **Waldo Weatherbee** (unverified): formal, strict, conscientious, devoted to the school
- **Floyd Clayton** (unverified): demanding, team-minded, encouraging
- **Jason Blossom** (unverified): no profile. Note: twin brother of Cheryl. Recommended: leave out of the interface altogether

### 1.2 How far the temperament readings are supported
The articles are mostly about plot and give little temperament. For the characters marked "partly" they support some of the descriptors.
For those marked "unverified" they give only the role; the descriptors are the author's general knowledge of the series.
The trait numbers in `canon.json` translate the descriptors. The first seven follow the order of `traits()` in `src/usa/people.ts`
(ambition, loyalty, charisma, competence, integrity, negotiation, leadership), the other seven are the extensions named in R4.
Teenagers' numbers describe disposition, so the module should lower competence for age.
No party, political direction or style is given for anyone: the articles state none, so the engine should draw them from the host unit.

### 1.3 Judgements the designers should know about
- **Optional**: Frank Andrews, Tabitha Tate, Forsythe Jones Sr., Myles McCoy, Gladys Jones and Jellybean Jones live elsewhere or appear only later.
- **Softened on purpose**: Hiram Lodge simply lives and works in New York; FP Jones has irregular work; Jughead lives in his father's household [A], because his housing situation in the series is on the exclusion list.
- **Conflicts between articles**: Fred and Mary, FP and Gladys, and the McCoys are "ex" in the list article but separated or still married in the season 1 article. The sheet uses married, living apart.
- **Unknown**: the first names of the mothers of Kevin and Reggie, Toni's parents, the Cooper grandparents. Generate them if needed.
- Left out although present early: Geraldine Grundy, Chuck Clayton, Charles Smith, Chic, Claudius Blossom, gang members; classmates beyond the listed ones can be generated.

### 1.4 Opening ties (strength is [A]; parent and sibling links are in the data file)
- hal – alice: spouse, 0.4 (living together)
- hiram – hermione: spouse, 0.5 (living in different cities)
- clifford – penelope: spouse, 0.2 (living together)
- fred – mary: spouse, 0.1 (living apart)
- fp – gladys: spouse, -0.1 (living apart; one article says ex-wife)
- sierra – myles: spouse, 0.1 (mostly apart; one article says ex-husband)
- archie – betty: friend, 0.8 (next-door neighbours since childhood)
- archie – jughead: friend, 0.2 (old friends, cooled at the opening)
- betty – kevin: friend, 0.7
- archie – reggie: rival, -0.2 (team-mates and rivals)
- fred – fp: friend, 0.1 (old schoolmates and former partners, strained)
- fred – hermione: friend, 0.4 (knew each other at school)
- hiram – clifford: rival, -0.6
- fred – hiram: rival, -0.4
- hal – clifford: rival, -0.6 (long-standing dislike between the two families)

Teen romances are not recorded. The old school romances of the parents are recorded only as acquaintance.

## 2. Chronology
Evidence:
- The core teenagers start their sophomore year after a summer (S2, S3).
- Season 1 was filmed March-December 2016 and broadcast January-May 2017 (S3).
- The parents were at the local high school in 1992 (S4), so they were born about 1974-1978.
- School ends early in season 5, followed by a jump of seven years (S5).

Assumptions:
- The school year is 2016/17. 2017/18 is equally possible by the text; 2016 was chosen from the filming dates.
- Tenth-graders in September 2016 were born mostly in 2001; the exact day should be drawn by the world's seed.
- Polly 1999, Jellybean 2006, Tabitha 2000, the older generation and all non-1975 parents are estimates.
- The 1950s setting of the last season is an alternative timeline and is ignored.

Consequence for R15: a start on 2027-01-01 needs a pre-roll of 10 years and 4 months.

## 3. The town
### 3.1 Location evidence
- The article on the comics' town (S6) reports that the pilot places the town in "Rockland County", a name only New York has.
- The same article notes that the series' town is isolated and close to the Canadian border, unlike the real county.
- The comics avoid a fixed place. Early issues used Riverdale, New York; the creators named Hiawatha, Kansas and Haverhill, Massachusetts as models; the editors called it a state of mind.
- River: Sweetwater River (S3). Southside is the poorer part of town; Northside is named in S4.
- Neighbours: Greendale (series and comics), Midvale (comics only). Others often associated with the series, such as Centerville and Seaside, were not found as towns in the articles read: unverified, not in the data.
- Size: no population figure found. The comics suggest a medium-sized town, perhaps a suburb. Proposal: 12,000 [A].

### 3.2 Host county
| option | for | against | pack figures |
|---|---|---|---|
| **Rockland, NY (36087), default** | the only county named for the series; near New York City, which suits the Lodge links and Lodge Industries; has a county government; politically mixed | suburban, not isolated; no border; in the pack its five towns cover much of the county | 357,397 people (2025); two-party Democratic share 0.441 in 2024; NY-17; senate 38, 40; assembly 96-99 |
| Clinton, NY (36019) | fits the isolation and the border; same state rules; has a county government; close to maple country (general knowledge) | not named by any source; 12,000 people would be 15% of the county | 78,138; 0.489; NY-21; senate 45; assembly 115 |
| Essex, MA (25009) | contains Haverhill, the model for the comics' school; other state rules, useful as a contrast test | comics evidence only; **no county government in the pack**, so R14 relations would be thin | 826,653; 0.604; MA-03, MA-06 |

Brown County, Kansas (Hiawatha) was checked and rejected: 9,104 people, fewer than the town itself.
In Rockland the slice is 3.4% of the county's population.

Real places called Riverdale in the pack: Riverdale, Illinois (10,280) and Riverdale, Georgia (14,637); none in New York.
The pack also has Greendale, Wisconsin (14,426) and Midvale, Utah (36,099). Riverdale in the Bronx is a neighbourhood, not a pack place.

### 3.3 Institutions
| institution | holder | sources | note |
|---|---|---|---|
| Mayor of Riverdale | sierra | S2 S3 | elected office: season 2 has a mayoral election |
| Riverdale town council | none named | S5 | named in the articles only for a later season; members at the opening unknown: generate them; seat count is an assumption |
| Riverdale police (sheriff) | tomk | S1 S2 S3 | a later mayor appoints the sheriff (S2), which supports R5 |
| Municipal court | none named | M | no court or judge of the opening situation in the articles read |
| Riverdale High School | weatherbee | S1 S2 S6 | school colours blue and gold, school paper Blue and Gold |
| Southside High School | none named | S1 S2 | exists at the opening, closed later in the series: the model must not copy the closure |
| Riverdale school board | none named | S7 | comics only (a school board and a superintendent exist) |
| The Riverdale Register | alice | S2 S3 |  |

The seat count of the council, the judge, the school board members and the district attorney are not given for the opening. The district attorney is the host county's real office, so no series name may be attached to it.

### 3.4 Businesses
| firm | sector | owners | employees [A] | note |
|---|---|---|---|---|
| Blossom Maple Farms | food processing and forestry | clifford | 260 | the series calls maple syrup the main export of the town; also named Blossom Maple Syrup |
| Andrews Construction | construction | fred | 24 | founded together with FP Jones, who later left the firm |
| The Riverdale Register | newspaper | hal, alice | 12 |  |
| Pop's Chock'lit Shoppe | catering | pop | 9 |  |
| Lodge Industries | property and holding company | hiram | 15 | seat in New York; employment figure is only the local presence |
| The Pembrooke | residential building | hermione | 4 |  |
| Mantle car dealership | car trade | marty | 18 | the season 3 article calls it Jamboree Luxury Cars; use the neutral name |
| Twilight Drive-In | entertainment | not given | 6 | owner not given in the articles read; it is about to close in the opening situation: the model decides |
| Bijou | cinema | not given | 8 | mentioned as a former workplace of Hermione; status at the opening unknown |
| Spiffany's | retail | not given | 7 | as above; the name is a play on a real brand: better left out |
| Sunnyside Trailer Park | rental housing | not given | 3 | on the Southside; owner not given |
| Riverdale Mall | shopping centre | not given | 140 | comics only |

"Spiffany's" plays on a real brand and is better left out. The Whyte Wyrm bar is left out because the series ties it to the gang.

## 4. Exclusion list
The module must not carry:
- all killings, shootings, assaults, disappearances and the investigations around them
- the death of Jason Blossom and of any other character as a plot event
- the gang (Southside Serpents) and rival gangs, their membership, bar and rites
- drug production and trade
- the fraud and embezzlement case, imprisonment and organised crime around Hiram Lodge
- masked attackers, serial offenders, vigilante groups
- cults, the convent home, forced confinement, juvenile detention and prison plots
- the role-playing-game plot and the deaths tied to it
- the teacher-pupil relationship: Geraldine Grundy is not carried at all
- every romance, sexual or intimate story line of persons under 18
- the pregnancy of Polly Cooper and her children
- Charles Smith and Chic, and the hidden-parentage plots
- suicide and self-harm, mental illness, addiction and alcohol dependence
- abuse within families (including that by parents of the Blossom, Mantle and Jones families)
- homelessness and foster care of Jughead Jones
- harassment and shaming plots at school (Chuck Clayton is not carried)
- sexual orientation, ethnicity, religion and health as attributes of a person
- supernatural powers, curses, time travel, parallel worlds and the 1950s timeline
- later careers and offices shown in the series (military, FBI, Wall Street, mayoralties, ownership changes) as predetermined outcomes
- later firms and projects of the series (prison, SoDale, casino, speakeasy, boxing gym)
- the closure of the Southside school and of the drive-in, the town losing its charter
- the hit-and-run and death of Fred Andrews, and any mention of the death of the actor
- actors, their likeness, logos, posters, quotations, episode titles and plot summaries
- family feud origin stories involving killings between ancestors

A designer can test data and texts against this list; the raw article files contain plot and must never be copied into the module.

## 5. Names and rights
- As the articles state it (S1, S16): the characters come from Archie Comics (publisher Archie Comic Publications, Inc.); the series was produced by Warner Bros. Television and CBS Studios with Berlanti Productions and Archie Comics.
- None of the articles read contains a full ownership statement, so the wording of the notice in R11 ("jogtulajdonosok") is the safe one.
- This is not legal advice: the notice of R11 does not by itself give permission to use the names. Suggestion: keep every name in the data file only (R4 already forbids engine logic keyed to names), so that a public build could swap in original names without code changes.
- Namesakes outside the guard: Alice Cooper (musician) and Pop Tate (a 19th-century baseball player, S17). The fictional badge should always be shown with both.
- Wikipedia text is CC BY-SA 4.0; only facts were taken, and the sources are listed below.

## 6. Limits
- One source only (Wikipedia, tertiary); several passages there are themselves marked as lacking citations.
- Seasons 2, 4, 6 and 7 have no article in this set. The character article for Toni Topaz redirects to the list; Pop Tate is a disambiguation page.
- "In the opening situation" could not be confirmed for Marty Mantle (season 3), Toni Topaz (season 2), Tabitha Tate (season 5) and Frank Andrews (season 4), who first appear later.

## 7. Sources
| id | article | revision |
|---|---|---|
| S1 | Riverdale (American TV series) | 1393324686 (2026-12-26) |
| S2 | List of Riverdale characters | 1376932661 (2026-09-27) |
| S3 | Riverdale season 1 | 1392313457 (2026-12-19) |
| S4 | Riverdale season 3 | 1365363005 (2026-07-21) |
| S5 | Riverdale season 5 | 1393579283 (2026-12-27) |
| S6 | Riverdale (Archie Comics) | 1374203988 (2026-09-10) |
| S7 | List of Archie Comics characters | 1393021887 (2026-12-23) |
| S8 | Archie Andrews | 1393184188 (2026-12-24) |
| S9 | Betty Cooper | 1391987110 (2026-12-17) |
| S10 | Veronica Lodge | 1393272660 (2026-12-25) |
| S11 | Jughead Jones | 1391988195 (2026-12-17) |
| S12 | Cheryl Blossom | 1391986770 (2026-12-17) |
| S13 | Kevin Keller (character) | 1391988258 (2026-12-17) |
| S14 | Hiram Lodge | 1385407527 (2026-11-13) |
| S15 | Reggie Mantle | 1391988638 (2026-12-17) |
| S16 | Archie Comics | 1393009774 (2026-12-23) |
| S17 | Pop Tate | 933060819 (2019-12-29) |
