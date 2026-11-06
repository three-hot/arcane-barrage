"""Render the six printable field-guide plates from the shipped artwork and game captures."""
from pathlib import Path
import json
import math
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "prototype" / "assets"
OUT = ROOT / "prototype" / "grimoire"
FRAMES = ROOT / "evidence" / "spell-gallery"
FONTS = Path("C:/Windows/Fonts")
OUT.mkdir(exist_ok=True)
ATLAS = Image.open(ASSETS / "spells/projectiles.webp").convert("RGBA")
CHECKS = json.loads((FRAMES / "checks.json").read_text("utf-8"))["results"]
# Each caption describes a shipped mechanic. The first four captions correspond to 1/3/5/7.
COPY = {
    "fire": ("火","灼烧",(244,145,91),("火球直射，命中后溅射。","两枚火球先后出膛。","陨石从高处落向目标。","连续落下五轮陨石。"),("爆炸波及更远","命中迸出火星弹","陨石分裂为碎片"),"点燃目标，持续造成伤害。"),
    "wind": ("风","分裂",(127,221,191),("风针沿直线穿透目标。","双轨风针平行推进。","放大的弧刃贯穿敌群。","三道风刃依次扇形展开。"),("风针飞行提速","增加穿透次数","裂空刃再提速、再穿透"),"命中后向外分出小型风弹。"),
    "thunder": ("雷","麻痹",(197,163,255),("雷弹命中后跳向近敌。","双叉雷弹同时出手。","雷核留下持续脉冲的节点。","三枚雷核分次布下雷阵。"),("延长跳链距离","增加跳链次数","延长跳链并加快施法"),"命中时短暂麻痹敌人。"),
    "water": ("水","护盾",(117,201,243),("重弹命中后使敌人减速。","双涡水弹从两侧推进。","宽幅潮墙扫过前方敌人。","三重潮墙连续推进并击退。"),("延长减速时间","加重减速并提升穿透","拓宽潮墙并延长减速"),"命中敌人时为法师补充护盾。"),
    "wood": ("木","藤蔓",(175,213,112),("追踪叶弹自动修正方向。","三叶分别追击多个目标。","种荚爆开，放出追踪叶片。","双荚追敌，命中生出藤蔓。"),("提高追踪能力","提升叶速与索敌范围","加强追踪并加快施法"),"在目标脚下生出藤蔓，减速并持续伤害。"),
    "earth": ("土","地刺",(221,181,115),("岩锤抛向目标，落地震击。","三块落岩分批击中落点。","落岩向前连续推出震脊。","岩脊与地裂震环一同扩散。"),("扩大落地波及范围","进一步扩大溅射","扩大重岩波及范围"),"在命中处生成持续伤害的地刺。")
}
def face(size, family="msyh.ttc"):
    return ImageFont.truetype(str(FONTS / family), size)

def art(row, column):
    size = ATLAS.width // 4
    if row == 0 and column == 0:
        # Preserve the approved starter texture shown in the meadow.
        mask = Image.open(ASSETS / "meadow/kenney/flame_01.png").convert("L")
        red = Image.new("L", mask.size, 255)
        green = mask.point(lambda p:40+215*min(1,p/195))
        blue = mask.point(lambda p:8+178*min(1,p/195)**3)
        alpha = mask.point(lambda p:255*min(1,p/195*2.8))
        return Image.merge("RGBA",(red,green,blue,alpha))
    return ATLAS.crop((column*size,row*size,(column+1)*size,(row+1)*size))

def fit_sprite(canvas, image, box):
    image=image.copy()
    bbox=image.getchannel("A").getbbox()
    if bbox: image=image.crop(bbox)
    image.thumbnail((box[2]-box[0],box[3]-box[1]), Image.Resampling.LANCZOS)
    x=(box[0]+box[2]-image.width)//2
    y=(box[1]+box[3]-image.height)//2
    canvas.alpha_composite(image,(x,y))

def plate(element, row):
    family,sub,accent,captions,even,sub_note=COPY[element]
    levels={r["lv"]:r for r in CHECKS if r["el"]==element}
    cream=(244,235,207); muted=(181,193,174); rule=(89,102,87)
    canvas=Image.new("RGBA",(1440,1024),(20,35,34)); d=ImageDraw.Draw(canvas)
    for y in range(490):
        t=1-y/490
        d.line((0,y,1440,y),fill=tuple(round(18+c*.085*t) for c in accent[:3]))
    def label(x,y,s,size,color=cream,font="msyh.ttc"):
        d.text((x,y),s,font=face(size,font),fill=color,anchor="lt")
    d.rectangle((20,20,1419,1003),outline=rule)
    label(51,43,"魔法远征",25,cream,"simsun.ttc")
    label(180,47,"／  六系法术图鉴",17,muted)
    label(1195,45,"主位形态与辅位效果",18,muted)
    d.line((51,89,1388,89),fill=rule)
    label(54,126,family+"系",93,cream,"simsun.ttc")
    label(56,250,levels[7]["name"],41,accent,"simsun.ttc")
    label(57,319,captions[3],21,muted)
    # Fine concentric engraving behind the enlarged final spell.
    cx,cy=567,256
    for radius in (108,135,146):
        d.arc((cx-radius,cy-radius,cx+radius,cy+radius),193,490,fill=rule,width=1)
    for i in range(24):
        a=i*math.pi/12
        d.line((cx+139*math.cos(a),cy+139*math.sin(a),cx+146*math.cos(a),cy+146*math.sin(a)),fill=rule)
    fit_sprite(canvas,art(row,3),(395,110,743,404))
    shot=Image.open(FRAMES/(element+".png")).convert("RGBA")
    shot=ImageOps.fit(shot,(576,288),method=Image.Resampling.LANCZOS)
    canvas.alpha_composite(shot,(805,111))
    d.rectangle((804,110,1382,400),outline=rule)
    label(808,408,"实机演练画面",16,muted)
    label(52,456,"主技能形态",25,cream,"simsun.ttc")
    d.line((204,470,1388,470),fill=rule)
    for col,level in enumerate((1,3,5,7)):
        x=50+col*338
        d.rectangle((x,496,x+323,755),fill=(27,43,40),outline=(73,88,74))
        label(x+15,511,"Lv."+str(level),22,accent,"georgiai.ttf")
        fit_sprite(canvas,art(row,col),(x+32,540,x+294,646))
        label(x+16,665,levels[level]["name"],26,cream,"simsun.ttc")
        label(x+16,713,captions[col],16,muted)
    label(53,794,"进阶强化",23,cream,"simsun.ttc")
    for col,level in enumerate((2,4,6)):
        x=211+col*399
        label(x,793,"Lv."+str(level),21,accent,"georgiai.ttf")
        label(x+66,794,even[col],18,muted)
    d.line((52,852,1388,852),fill=rule)
    label(53,884,"辅位",20,muted)
    label(122,874,sub,36,accent,"simsun.ttc")
    label(249,887,sub_note,21,cream)
    label(53,954,"角色 Lv. 2 / 4 / 6 / 9 / 12 / 16 时，主技能对应升至 Lv. 2 至 Lv. 7。",17,muted)
    canvas.convert("RGB").save(OUT/(element+".png"),optimize=True)

for row,element in enumerate(COPY):
    plate(element,row)
print("Rendered six 1440 × 1024 spell plates.")
