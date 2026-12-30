import re
STATES = {'Alabama':'AL','Alaska':'AK','Arizona':'AZ','Arkansas':'AR','California':'CA','Colorado':'CO','Connecticut':'CT','Delaware':'DE','District of Columbia':'DC','Florida':'FL','Georgia':'GA','Hawaii':'HI','Idaho':'ID','Illinois':'IL','Indiana':'IN','Iowa':'IA','Kansas':'KS','Kentucky':'KY','Louisiana':'LA','Maine':'ME','Maryland':'MD','Massachusetts':'MA','Michigan':'MI','Minnesota':'MN','Mississippi':'MS','Missouri':'MO','Montana':'MT','Nebraska':'NE','Nevada':'NV','New Hampshire':'NH','New Jersey':'NJ','New Mexico':'NM','New York':'NY','North Carolina':'NC','North Dakota':'ND','Ohio':'OH','Oklahoma':'OK','Oregon':'OR','Pennsylvania':'PA','Rhode Island':'RI','South Carolina':'SC','South Dakota':'SD','Tennessee':'TN','Texas':'TX','Utah':'UT','Vermont':'VT','Virginia':'VA','Washington':'WA','West Virginia':'WV','Wisconsin':'WI','Wyoming':'WY'}
TERR = {'American Samoa':'AS','Guam':'GU','Northern Mariana Islands':'MP','Northern Marianas':'MP','Puerto Rico':'PR','Virgin Islands':'VI','U.S. Virgin Islands':'VI','United States Virgin Islands':'VI','Democrats Abroad':'DA','Washington, D.C.':'DC','Washington D.C.':'DC','D.C.':'DC','Georgia (US state)':'GA','Georgia (U.S. state)':'GA','Washington (state)':'WA','Washington State':'WA'}
ALL = dict(STATES); ALL.update(TERR)
_names = sorted(ALL, key=len, reverse=True)
def code(text):
    """postal code of the first state/territory name that the text starts with ('' if none)."""
    t = re.sub(r'[#†‡*\[\]]', '', text).strip()
    for n in _names:
        if t == n or t.startswith(n + ' ') or t.startswith(n + ',') or t.startswith(n + '('): return ALL[n]
    return ''
POSTAL = sorted(STATES.values())
