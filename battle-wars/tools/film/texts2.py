"""Movie 2: subtitles (.srt) and the YouTube text, with the right times: python3 tools/film/texts2.py"""
import json, os, textwrap
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')); C = f'{R}/build/film/cues/'; NAME = 'Battle_Wars_Soul_Stealers_Annihilation'
ORDER = 'ruin took title2 bye mars ring brief suits fort zerog cage prisma frame bridge plot boo split start voyage planet behemoth call grab bombs dog alone rescue last1 last2 last3 newyear wash mars2 party credits wish mask'.split()
WHO = dict(aaron='Aaron', fake='"Aaron"', flare='Flare', eric='Eric', leon='Leon', greg='Greg', santa='Santa', juniper='Juniper', blip='Blip', quozz='Commander Quozz', bleak='Baron Bleak', kid='Kid', soul='Soul Stealer', pip='Pip the elf', prisma='Prisma', umbra='General Umbra', nina='Nina', cog='Cog', fred='Fred Yeehaw', man='Coffee man', goon='Goon', pa='Loudspeaker', everyone='Everyone', all='Everyone')
j = {s: json.load(open(C + s + '.json')) for s in ORDER if s != 'credits'}; at = {}; t = 0
for s in ORDER: at[s] = t / 24; t += j[s]['frames'] if s != 'credits' else round(json.load(open(f'{R}/build/film/credits2.json')).get('dur', 462.0) * 24)
tc = lambda x: '%02d:%02d:%02d,%03d' % (x // 3600, x // 60 % 60, x % 60, round(x * 1000) % 1000); mm = lambda x: '%d:%02d' % (x // 60, x % 60); L = []
for s in j:
    l = j[s]['lines']; l = l.values() if isinstance(l, dict) else l
    for q in l:
        if q.get('text'): L.append((at[s] + q['t0'], at[s] + q['t1'], q['who'], q['text']))
L.sort(); n = 0
with open(f'{R}/output/{NAME}.srt', 'w') as f:
    for i, (a, b, who, x) in enumerate(L):
        parts = textwrap.wrap(f"{WHO.get(who, who.title())}: {x}", 84); e = min(b + 0.35, L[i + 1][0] - 0.02 if i + 1 < len(L) and L[i + 1][0] > b - 0.3 else b + 0.35); tot = sum(map(len, parts)); p = a
        for q in parts:
            d = (max(e, a + 0.5) - a) * len(q) / tot; n += 1; f.write(f'{n}\n{tc(p)} --> {tc(p + d)}\n' + '\n'.join(textwrap.wrap(q, 42)) + '\n\n'); p += d
CH = [('ruin', 'How did it get this bad?'), ('bye', 'Goodbye, Blip!'), ('brief', 'Santa got took'), ('zerog', 'Fight 1: Santa in space'), ('prisma', 'Prisma'), ('frame', 'It was not Aaron!'), ('boo', 'The city says boo'), ('split', 'Somebody has to stay'), ('voyage', 'To another planet'), ('behemoth', 'Fight 2: the Behemoth'), ('call', 'A mysterious call'), ('grab', 'Greg gets thrown into space'), ('bombs', 'The city in danger'), ('alone', 'Fight 3: Aaron alone'), ('rescue', 'Breaking out'), ('last1', 'The final battle'), ('last3', 'One minute to midnight'), ('newyear', 'A new year'), ('party', 'The party'), ('credits', 'Credits'), ('wish', 'Happy New Year 2027! 🎆'), ('mask', 'Wait... what is that?')]
songs = 'songs2.txt'; p = f'{R}/build/film/{songs}'; SONGS = open(p).read().strip() if os.path.exists(p) else 'All music was written for this movie.'
D = f"""TITLE:
BATTLE WARS: Soul Stealer's Annihilation | Animated Superhero Movie ⚡💜

DESCRIPTION:
Santa got TOOK! 😱 On Christmas morning somebody steals Santa Claus out of the sky, and the whole Battle Wars team flies to another planet to bring him home.

But that is exactly what the Soul Stealer wants. He steals POWERS. He makes the whole city hate Battle Wars. And when the team is far away, he comes for Battle City... and only Aaron is there. 💥

Can one hero with one glove stop him before midnight on New Year's Eve?

⚡ Giant fights: Santa in space, Leon against the Behemoth, and one EPIC final battle
🚗 Flying cars, lightning and the bravest snowball ever
⭐ 4 new characters: Prisma, General Umbra, Nina and Cog
🤠 And somebody from the series comes back to help. Watch the sky!
👀 Stay until AFTER the credits. Something is still out there... 😈

💬 Comment below: whose power would you want?
🔔 Subscribe so you don't miss the next one!

CHAPTERS:
""" + '\n'.join(f'{mm(at[s])} {x}' for s, x in CH) + f"""

MUSIC:
{SONGS}

Voices and pictures were made with a computer.

Created by Nick

#BattleWars #Superhero #Animation #SoulStealer #NewYear #youtube #videos #shorts #homepage #movie

TAGS:
battle wars, battle wars movie, soul stealer, soul stealers annihilation, animated movie, superhero movie, superhero animation, 3d animation, kids animation, animated short film, santa, new years eve, original series
"""
open(f'{R}/output/{NAME}_YouTube_Description.txt', 'w').write(D); print(n, 'subtitles, film length', mm(t / 24))
# the spare copy has only music that may be used freely when it is named
OWN = D.replace(SONGS, open(f'{R}/build/film/songs2_b.txt').read().strip()); open(f'{R}/output/{NAME}_safe_music_YouTube_Description.txt', 'w').write(OWN)
