import re,sys,html
t=open(sys.argv[1],encoding='utf8',errors='replace').read()
t=re.sub(r'(?s)<!--.*?-->','',t);t=re.sub(r'(?s)<(script|style).*?</\1>','',t);t=re.sub(r'\s*\n\s*',' ',t);t=re.sub(r'(?i)<br ?/?>|</tr>|</p>|</li>|</div>|</h\d>','\n',t);t=re.sub(r'<[^>]+>','|',t);t=html.unescape(t);t=re.sub(r'[|\s]*\n[|\s]*','\n',t);t=re.sub(r'\s*\|[|\s]*','|',t);print(t)
