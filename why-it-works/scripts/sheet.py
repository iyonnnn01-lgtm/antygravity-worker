# usage: python scripts/sheet.py out.jpg cols cellw img1 img2 ...   (labels each cell with its file name)
import sys
from PIL import Image, ImageDraw
out, cols, cw = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
files = sys.argv[4:]
ims = [Image.open(f).convert("RGB") for f in files]
ch = int(cw * ims[0].height / ims[0].width)
rows = (len(ims) + cols - 1) // cols
sheet = Image.new("RGB", (cols * (cw + 4), rows * (ch + 4)), "black")
for i, (im, f) in enumerate(zip(ims, files)):
    im = im.resize((cw, ch), Image.LANCZOS)
    d = ImageDraw.Draw(im); name = f.replace("\\", "/").split("/")[-1]
    d.rectangle([0, 0, 8 + 7 * len(name), 16], fill="black"); d.text((4, 2), name, fill="white")
    sheet.paste(im, ((i % cols) * (cw + 4), (i // cols) * (ch + 4)))
sheet.save(out, quality=88)
