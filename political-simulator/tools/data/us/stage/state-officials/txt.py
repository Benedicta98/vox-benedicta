import sys,re,html
t=open(sys.argv[1],encoding='utf-8').read()
b=re.sub(r'<script.*?</script>|<style.*?</style>|<!--.*?-->','',t,flags=re.S)
m=re.search(r'<main.*?</main>',b,flags=re.S)
if m: b=m.group(0)
b=re.sub(r'<a [^>]*href="([^"]*)"[^>]*>',lambda m:' [['+m.group(1)+']] ',b) if len(sys.argv)>2 and sys.argv[2]=='links' else b
b=re.sub(r'<[^>]+>','\n',b)
b=html.unescape(b)
lines=[l.strip() for l in b.split('\n')]
print('\n'.join(l for l in lines if l))
