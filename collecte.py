"""Acquisition reproductible des seuls exports du cas. Les fichiers bruts restent hors Git."""
import csv, io, urllib.request, concurrent.futures, hashlib, json
from pathlib import Path
SOURCE = 'https://raw.githubusercontent.com/abhinxx/kaoly-hackathon-2026/c15718258f037136489e2aea5a8225390ad3687d/data/'
FILES = dict(m='stock/stock_magasins', v='stock/stock_vehicules', h='rh/planning_techniciens',
 b='interventions/interventions_planifiees', d='commerce/devis', c='contrats/contrats_maintenance',
 g='stock/garanties_constructeur', s='rh/salaries', k='stock/catalogue_pieces',
 i='interventions/interventions_idf', l='interventions/interventions_lyon', p='interventions/pieces_utilisees',
 e='parc/parc_equipements', f='finance/factures_idf_sage', y='finance/factures_lyon_ebp')
folder=Path('data')
folder.mkdir(exist_ok=True)
def get(item):
    key, name=item
    path=folder/(key+'.csv')
    if not path.exists():
        blob=urllib.request.urlopen(SOURCE+name+'.csv',timeout=70).read()
        path.write_bytes(blob)
    blob=path.read_bytes()
    rows=csv.reader(io.StringIO(blob.decode('utf-8-sig')),delimiter=';' if 'lyon' in name else ',')
    head=next(rows)
    data=[r for r in rows if r]
    assert all(len(r)==len(head) for r in data),key
    return key,data,dict(file=name+'.csv',rows=len(data),sha=hashlib.sha256(blob).hexdigest())
with concurrent.futures.ThreadPoolExecutor(5) as pool:
    batches=list(pool.map(get,FILES.items()))
raw={key:r for key,r,_ in batches}
sources={key:item for key,_,item in batches}
if __name__=='__main__':
    print({k:len(v) for k,v in raw.items()})
