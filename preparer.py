"""Projection minimisée et rapprochements des exports officiels pour le Worker."""
import json, math, re, datetime as dt
from collections import Counter, defaultdict
from collecte import raw, sources, folder, SOURCE
import urllib.request

def date(s):
    if '/' not in s: return s[:10]
    d,m,y=s.split()[0].split('/')
    return f'{int(y)%100+2000}-{m}-{d}'
def day(s): return dt.date.fromisoformat(s)
def amount(s): return round(float(re.sub(r'\s','',s).replace(',','.'))*100)
def site(s): return {'Vénissieux':'Lyon','Gennevilliers':'Paris'}[s]
def minutes(s):
    if 'h' in s:
        h,m=s.split('h')
        return int(h)*60+int(m)
    return int(s)
def unique(rows):
    n=Counter(r[0] for r in rows)
    return {r[0]:r for r in rows if n[r[0]]==1}

start,end='2025-12-01','2026-11-30'
data=dict(sources=sources,url=SOURCE)
mailbox=folder/'courriels.jsonl'
if not mailbox.exists():
    mailbox.write_bytes(urllib.request.urlopen(SOURCE+'messagerie/courriels.jsonl',timeout=70).read())
data['offers']={}
data['contested']={}
data['lastMail']={}
data['anniversaries']={r[0]:r[9] for r in raw['c'] if r[9] and not r[7] and r[8]=='actif' and r[4]=='expresse'}
with mailbox.open(encoding='utf-8-sig') as messages:
    for line in messages:
        message=json.loads(line)
        if message['date'][:10]>end: continue
        body=message['objet']+' '+message['corps']
        ids=set(re.findall(r'(?<![A-Z0-9])(?:FA\d{4}-\d+|LY-F\d{4}-\d+)(?!\d)',body))
        for ref in ids:
            if not message['de'].endswith('brevane-fc.fr') and re.search(r'erreur|contest|litige',body,re.I):
                data['contested'][ref]=max(data['contested'].get(ref,''),message['date'][:10])
            if message['de'].endswith('brevane-fc.fr') and re.search(r'relance|impay',body,re.I):
                data['lastMail'][ref]=max(data['lastMail'].get(ref,''),message['date'][:10])
        if message['boite'].startswith('contrats@') and message['de']==message['boite']:
            match=re.fullmatch(r'Renouvellement de votre contrat (CT-[A-Z]+-\d+)',message['objet'])
            if match:
                data['offers'][match[1]]=message['date'][:10]
data['plans']=[[r[0],site(r[3]),r[1],r[2],*r[7:12],r[6]] for r in raw['b']]
data['shops']={r[0]:list(map(int,r[1:])) for r in raw['m']}
data['vans']=[[a,b,int(c),int(d)] for a,b,c,d in raw['v']]
data['staff']={r[0]:[site(r[6]),r[4],r[12]] for r in raw['s'] if not r[9] and r[12]}
data['work']={r[1]+r[0]:r[2] for r in raw['h'] if r[0] in {p[2] for p in data['plans']}}
data['quotes']=[[r[0],site(r[1]),r[3],r[4],amount(r[7]),r[8]] for r in raw['d'] if start<=r[3]<=end]
data['contracts']=[[r[0],'Lyon' if r[0].startswith('CT-LY') else 'Paris',r[2],r[4],amount(r[5]),r[7],r[8]] for r in raw['c']]
data['claims']=[[r[0],'Lyon' if r[1].startswith('LY') else 'Paris',r[1],r[4],r[5],amount(r[6]),r[7],amount(r[8])] for r in raw['g']]
contracts=unique(raw['c'])
equipment=unique(raw['e'])
catalogue=unique(raw['k'])
data['assetsById']={k:[r[1],site(r[2]),r[3],r[11]] for k,r in equipment.items()}
data['contractOwners']={k:r[1] for k,r in contracts.items()}
data['prices']={k:[r[1],amount(r[4]),amount(r[5])] for k,r in catalogue.items()}
data['recent']={}
data['toCheck']=[]
data['debtOwners']={}
data['billNumbers']=[]
data['ledger']=[]
data['sales']={r[0]:[r[2],r[6],r[11]] for r in raw['d'] if start<=r[3]<=end}
covered={r[1] for r in raw['c']}|{r[1] for r in raw['e'] if r[11]}
parts=defaultdict(list)
for r in raw['p']: parts[r[0]].append((r[1],float(r[2])))
quotes={r[11]:r for r in unique(raw['d']).values() if r[11] and r[8] in ('a_envoyer','en_attente','sans_reponse')}
bills=defaultdict(list)
byjob=defaultdict(list)
debt=[]
for lyon in (False,True):
    for r in raw['y' if lyon else 'f']:
        number,issued,account=r[:3]
        data['billNumbers'].append(number)
        job=r[4 if lyon else 5]
        ht,ttc=amount(r[5 if lyon else 7]),amount(r[6 if lyon else 9])
        due,paid,n=r[-3:]
        if date(issued)<=end:
            data['ledger'].append([number,'Lyon' if lyon else 'Paris',account,date(issued),date(due),date(paid) if paid and date(paid)<=end else '',ht,ttc,n,job,r[3 if lyon else 4].lower()])
        bills[account].append((date(issued),ht))
        if job: byjob[job].append((number,account,ht,date(issued)))
        if date(issued)<=end and date(due)<end and (not paid or date(paid)>end):
            debt.append([number,'Lyon' if lyon else 'Paris',date(due),ttc,n,job])
            data['debtOwners'][number]=account
data['billedJobs']=list(byjob)
data.update(debt=debt,requests=[],reports=[],missing=[],checks=[])
for lyon in (True,False):
    agency='Lyon' if lyon else 'Paris'
    for id,r in unique(raw['l' if lyon else 'i']).items():
        if r[12].lower()!='terminee': continue
        account=r[3]
        eq=r[5 if lyon else 4]
        kind=r[6 if lyon else 5]
        when=date(r[10 if lyon else 9])
        duration=minutes(r[11])
        result=r[13].replace(' ','_')
        history=data['recent'].setdefault(account,[])
        history.append([when,id,kind,result])
        history.sort(reverse=True)
        del history[4:]
        # Rapprochement large par référence de bon. Les forfaits et regroupements restent à contrôler.
        if start<=when<=end and not byjob.get(id):
            data['toCheck'].append([id,agency,when,account,kind,duration,result])
        if start<=when<=end:
            if result=='devis_a_faire' and id in quotes:
                data['requests'].append([id,agency,when,kind,quotes[id][0],quotes[id][8]])
            if duration<=0 or not r[14 if lyon else 15].strip() or result=='non_resolu':
                data['reports'].append([id,agency,when,kind,duration,result,bool(r[14 if lyon else 15].strip())])
        if (lyon and kind=='DEP' and result=='resolu' and '2026-01-01'<=when<='2026-10-19'
            and day(when).weekday()<5 and r[15] and 0<duration and 0<=(day(date(r[15]))-day(when)).days<=42
            and account not in covered and not parts.get(id) and not byjob.get(id)
            and not any(0<=(day(t)-day(when)).days<=42 for t,_ in bills[account])):
            data['missing'].append([id,agency,when,duration])
        if kind not in ('RETOUR','revisite') or not byjob.get(id): continue
        asset=equipment.get(eq)
        if not asset or asset[1]!=account: continue
        ct=contracts.get(asset[11])
        if not ct or ct[1]!=account or not (ct[3]<=when<=(ct[7] or end)): continue
        if any(k not in catalogue for k,q in parts[id]): continue
        cost=sum(round(amount(catalogue[k][5])*q) for k,q in parts[id])
        for number,client,ht,issued in byjob[id]:
            if client==account and start<=issued<=end:
                data['checks'].append([number,agency,id,ct[0],ct[2],ht,cost,duration,when])
for k in ('missing','checks','requests','reports','debt'): print(k,len(data[k]))
print('base HT',sum(69+86*max(1,math.ceil(r[-1]/30)/2) for r in data['missing']))
print('echu TTC',sum(r[3] for r in debt)/100)
# Rapprochement SAV. Les numéros restent uniquement dans le fichier brut local.
from bisect import bisect_left
from csv import reader
phone=folder/'phone.csv'
if not phone.exists():
    phone.write_bytes(urllib.request.urlopen(SOURCE+'telephonie/appels_aircall.csv',timeout=70).read())
requests=defaultdict(list)
for key in ['i','l']:
    for row in raw[key]:
        d=dt.datetime.fromisoformat(row[1]) if key=='i' else dt.datetime.strptime(row[1],'%d/%m/%Y %H:%M')
        requests[row[3]].append(d)
for row in requests.values(): row.sort()
with phone.open(encoding='utf-8-sig') as source:
    lines=reader(source)
    next(lines)
    calls=sorted(enumerate(lines,2),key=lambda p:p[1][0],reverse=True)
answered={}
data['calls']=[]
for line,row in calls:
    stamp,service,number,client,wait,picked=row[:6]
    moment=dt.datetime.fromisoformat(stamp)
    if picked=='oui':
        answered[number]=moment
        continue
    if service not in ('SAV IDF','SAV Lyon') or not (start<=stamp[:10]<=end):continue
    if number in answered and answered[number]-moment<=dt.timedelta(hours=24):continue
    jobs=requests.get(client,[])
    i=bisect_left(jobs,moment)
    if client and i<len(jobs) and jobs[i]-moment<=dt.timedelta(hours=48):continue
    data['calls'].append(['AC-'+str(line),'Paris' if service=='SAV IDF' else 'Lyon',stamp,client,wait])
print('calls',len(data['calls']),'ledger',len(data['ledger']),'litiges',sum(1 for r in debt if r[0] in data['contested']))
(folder/'base.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
