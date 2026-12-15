"""Verify against the frozen registries and the history being continued."""
from pathlib import Path
import json,hashlib,sys,subprocess
baseline='9717031a400def968d8eea1e506f5b5d17efbcfe'
art=Path('reports/art-production')
out=art/'pipkin-q4-candidates'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
audit={}
def check(p,expected=None):
    h=sha(p)
    if expected:assert h==expected,(p,h,expected)
    if len(sys.argv)>1:assert sha(Path(sys.argv[1])/p)==h,p
    audit[p]=h
for row in read(art/'curlet-q4-approval-registry.json')['variants']:
    for fmt in ['blend','glb']:check(row['source_'+fmt],row['source_'+fmt+'_sha256'])
    for tex in row['textures']:check(tex['path'],tex['sha256'])
gold=read(art/'pipkin-q4-approval-registry.json')['pipkinFamilyFoundation']
for fmt in ['Blend','Glb']:check(gold['source'+fmt],gold['source'+fmt+'Sha256'])
for tex in gold['textures']:check(tex['path'],tex['sha256'])
kit=read('assets/creature/reusable-standards/GOLDEN-STANDARDS-MANIFEST.json')
check(kit['goldenComponentsBlend'],kit['goldenComponentsBlendSha256'])
check(kit['signatureEyeTexture']['standardCopy'],kit['signatureEyeTexture']['sha256'])
check('assets/references/mons/Pipkin/Pastel Pipkin Collection Catalog.png')
base=lambda p:json.loads(subprocess.check_output(['git','show',baseline+':'+p]))
f='content/creatures/families.json'
m=(art/'runtime-60-variants-manifest.json').as_posix()
old,new=base(f),read(f)
manifest=read(m)
assert manifest['totals']==dict(totalVariants=60,approvedCount=19,provisionalCount=41)
for path,h in read(art/'pipkin-q4-approval-registry.json')['modelFreeze']['sha256'].items():
    assert sha(path)==h,path
    audit[path]=h
ids=[f'PIP-00{i}' for i in range(1,9)]
for a,b in zip(base(m)['variants'],manifest['variants'],strict=True):
    if a['id'] not in ids:
        assert a==b
        check(a['runtimeGlb'],a['sourceGlbSha256'])
        continue
    assert b['approval']=='approved' and b['revision']=='q4'
    assert sha(b['sourceGlb'])==sha(b['runtimeGlb'])==b['sourceGlbSha256']
    assert b['runtimeGlbBytes']==Path(b['runtimeGlb']).stat().st_size
    for k in ['sourceGlb','sourceBlend','commit','approval']:
        assert b[k]==new['families']['pipkin']['variants'][b['id']][k]
        old['families']['pipkin']['variants'][a['id']][k]=b[k]
assert new==old
for p in [m,f,'docs/handoff/PIPKIN.md','tools/assets/stage_60_runtime_variants.py',*[f'public/assets/creature/variants/pipkin/{k}.runtime.glb' for k in ids]]:
    if len(sys.argv)>1:
        initial=subprocess.check_output(['git','show',baseline+':'+p])
        found=(Path(sys.argv[1])/p).read_bytes()
        assert initial==found or (not p.endswith('.glb') and initial.replace(b'\r\n',b'\n')==found.replace(b'\r\n',b'\n')),p
(art/'celestip-optics'/'locks.json').write_text(json.dumps(dict(base=baseline,sourceCheckoutCompared=len(sys.argv)>1,unmodifiedVariantEntries=52,approvalCounts=manifest['totals'],sha256=audit),indent=2))
print(len(audit),'locked files matched')
