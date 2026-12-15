"""Arrange untouched frame buffers on review sheets at 1:1. No resampling."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

out = Path('reports/art-production/celestip-optics')
ink, soft, paper = '#433449', '#735973', '#FBF7F3'

def frame(name):
    return Image.open(out / (name + '.png')).convert('RGB')

def text(page, xy, value, size, bold=False, color=ink, anchor='lm'):
    font = 'segoeuib' if bold else 'segoeui'
    ImageDraw.Draw(page).text(xy, value, font=ImageFont.truetype(font+'.ttf', size), fill=color, anchor=anchor)

def row(page, center, names, gap=0):
    images = [frame(n) for n in names]
    x = (page.width - sum(im.width for im in images) - (len(images)-1)*gap)//2
    for im in images:
        page.paste(im,(x,center-im.height//2))
        x += im.width + gap

page = Image.new('RGB',(1288,810),paper)
text(page,(36,42),'Celestip',38,True)
text(page,(1252,43),'THREE.JS   /   MATERIAL REVIEW      •      009',16,True,soft,'rm')
for x,name in [(36,'Before'),(652,'Opal + satin')]:
    text(page,(x,98),name,22,True)
row(page,425,['before/PIP-009/runtime','after/PIP-009/runtime'],16)
text(page,(36,764),'Same Q4 model, camera, exposure and morning light',19)
text(page,(1252,764),'WebGL 2    /    600 × 600 px',17,False,soft,'rm')
page.save(out/'Celestip-Before-After.png')

page = Image.new('RGB',(1200,1200))
for y,name in [(300,'side'),(900,'turn')]:
    row(page,y,[k+'/PIP-009/'+name for k in ['before','after']])
page.save(out/'Celestip-Angles.png')

page = Image.new('RGB',(1200,600))
row(page,300,['after/PIP-006/runtime','after/PIP-009/runtime'])
page.save(out/'Celestip-Pair.png')

# One render per row with both characters in the same frame.
page = Image.new('RGB',(360,392),frame('after/pair-128').getpixel((0,0)))
for y,px in [(84,128),(220,96),(324,64)]:
    row(page,y,['after/pair-'+str(px)])
page.save(out/'Celestip-Desktop.png')

page = Image.new('RGB',(636,448),paper)
for x,name in [(161,'Before'),(475,'After')]:
    text(page,(x,31),name,18,True,ink,'mm')
for y,px in [(128,128),(266,96),(375,64)]:
    row(page,y,[k+'/PIP-00'+id+'/'+str(px) for k in ['before','after'] for id in ['6','9']],8)
page.save(out/'Celestip-Matched.png')
