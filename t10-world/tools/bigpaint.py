"""Draws with the coordinates of a small picture but four times as fine, then saves it twice as large with clean edges."""
from PIL import Image as I, ImageDraw as D, ImageFont as F_
K = 4
class Pic:
    def __init__(s, size, c): s.size = size; s.im = I.new('RGBA', (size[0] * K, size[1] * K), c)
    def paste(s, o, at): s.im.paste(o.im if isinstance(o, Pic) else o, tuple(int(round(v * K)) for v in at))
    def save(s, path, out=2, **kw): n = (s.size[0] * out, s.size[1] * out); c, a = s.im.convert('RGB').resize(n, I.BOX), s.im.getchannel('A').resize(n, I.BOX); c.putalpha(a); c.save(path, **kw)
class Image:
    @staticmethod
    def new(mode, size, c): return Pic(size, c)
class Draw:
    def __init__(s, p): s.d = D.Draw(p.im)
    def b(s, q): q = [v for p in q for v in (p if isinstance(p, tuple) else (p,))]; return (q[0] * K, q[1] * K, max(q[0] * K, (q[2] + 1) * K - 1), max(q[1] * K, (q[3] + 1) * K - 1))
    def pts(s, l): return [(x * K, y * K) for x, y in l]
    def rectangle(s, q, fill=None): s.d.rectangle(s.b(q), fill=fill)
    def rounded_rectangle(s, q, r=0, fill=None): s.d.rounded_rectangle(s.b(q), r * K, fill=fill)
    def ellipse(s, q, fill=None): s.d.ellipse(s.b(q), fill=fill)
    def polygon(s, l, fill=None): s.d.polygon(s.pts(l), fill=fill)
    def line(s, l, fill=None, width=1, joint=None): s.d.line(s.pts(l), fill=fill, width=width * K, joint=joint)
    def point(s, p, fill=None): s.rectangle((p[0], p[1], p[0], p[1]), fill=fill)
    def text(s, p, t, font=None, fill=None, anchor=None): s.d.text((p[0] * K, p[1] * K), t, font=font, fill=fill, anchor=anchor)
    def textlength(s, t, font=None): return s.d.textlength(t, font=font) / K
class ImageDraw: Draw = Draw
class ImageFont:
    @staticmethod
    def truetype(f, px): return F_.truetype(f, int(px * K))
    load_default = staticmethod(F_.load_default)
