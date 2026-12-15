"""Record row spans as a guide to silhouette. Masks exclude captions and soft floor shadows."""
from PIL import Image
import numpy as np,json
from pathlib import Path
p=Path('reports/art-production/pipkin-q4-candidates')
p.mkdir(parents=True,exist_ok=True)
im=Image.open('assets/references/mons/Pipkin/Pastel Pipkin Collection Catalog.png').convert('RGB')
boxes=[(55,162,288,421),(549,162,777,421),(1031,213,1295,421),(32,447,283,706),(540,448,789,706),(1033,444,1285,706),(36,730,290,993),(533,727,792,993),(1029,723,1288,993)]
data={}
for i,b in enumerate(boxes,1):
    crop=im.crop(b)
    x=np.asarray(crop,float)
    mask=np.linalg.norm(x-[255,246,235],axis=2)>26
    spans=[]
    for t in range(5,100,5):
        r=np.where(mask[int(len(x)*t/100)])[0]
        spans.append(int(np.ptp(r)+1) if r.size else 0)
    data[f'PIP-{i:03}']={'catalogCrop':b,'widthAt5to95PercentPx':spans}
(p/'reference-profiles.json').write_text(json.dumps(data,indent=2))
