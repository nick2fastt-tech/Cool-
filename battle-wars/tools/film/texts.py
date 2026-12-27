"""Subtitles (.srt) and the YouTube text, with the right times: python3 tools/film/texts.py"""
import json, os, textwrap
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')); C = f'{R}/build/film/cues/'; NAME = 'Battle_Wars_The_Longest_Christmas_Eve'
ORDER = 'op1 op2 op3 op4 sky hq1 mall1 dusk clean blip mall2 fight1 low flight lair chase robot throne free deliver morning credits post base city home signal'.split()
WHO = dict(aaron='Aaron', flare='Flare', eric='Eric', leon='Leon', greg='Greg', santa='Santa', juniper='Juniper', blip='Blip', quozz='Commander Quozz', bleak='Baron Bleak', kid='Kid', soul='Soul Stealer', pip='Pip the elf', everyone='Everyone')
j = {s: json.load(open(C + s + '.json')) for s in ORDER if s != 'credits'}; at = {}; t = 0
for s in ORDER: at[s] = t / 24; t += j[s]['frames'] if s != 'credits' else round(json.load(open(f'{R}/build/film/credits.json')).get('dur', 390.0) * 24)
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
CH = [('op1', 'Opening song'), ('sky', 'Something is on the radar'), ('hq1', 'Santa Day!'), ('mall1', 'The empty chair'), ('dusk', 'The longest walk home'), ('clean', 'Clean everything!'), ('blip', 'The knock'), ('mall2', 'The mall at night'), ('fight1', 'Fight 1: Commander Quozz'), ('low', 'No more later'), ('flight', 'Sleigh One is go'), ('lair', 'Inside the fortress'), ('chase', 'Saucers!'), ('robot', 'Fight 2: Mega Quozz'), ('throne', 'Fight 3: Baron Bleak'), ('free', 'Santa!'), ('deliver', 'One hour, one city'), ('morning', 'Christmas morning'), ('credits', 'Credits'), ('post', 'One more thing...'), ('base', 'Special ending: the uninvited guest')]
D = f"""TITLE:
BATTLE WARS: The Longest Christmas Eve | Christmas Short Film 🎄⚡

DESCRIPTION:
It's Santa Day! Aaron, Flare, Eric, Leon and Greg are finally going to meet the REAL Santa at the mall. But his chair is empty... 😱

Is it because their headquarters is the messiest place in Battle City? Are they on the NAUGHTY list? Or did somebody TAKE Santa?

Green aliens, a flying sleigh, a giant robot, a grumpy baron who hates Christmas and one very small new friend. The team has only until midnight to save Christmas! 🎅🛸❄️

⚡ 3 big fights
⭐ 5 new characters: Santa, Juniper, Blip, Commander Quozz and Baron Bleak
🍪 And one closet you should NEVER open
👀 Stay until AFTER the credits for a special ending. Somebody is back... 😈

💬 Comment below: who is your favorite new character?
🔔 Subscribe so you don't miss the next one!

CHAPTERS:
""" + '\n'.join(f'{mm(at[s])} {x}' for s, x in CH) + """

SONGS IN THIS FILM:
🎵 "Santa Claus Is Coming to Town" by The Jackson 5 (written by J. Fred Coots and Haven Gillespie)
🎵 "This Christmas" by Chris Brown (written by Donny Hathaway and Nadine McKinnor)
🎵 "Santa Tell Me" by Ariana Grande (written by Ariana Grande, Savan Kotecha and Ilya Salmanzadeh)
I do not own these songs. All rights belong to their owners. All other music was written for this film.

Voices and pictures were made with a computer.

Created by Nick

#BattleWars #Christmas #Animation #ShortFilm #Santa #youtube #videos #shorts #homepage #movie

TAGS:
battle wars, battle wars christmas, the longest christmas eve, christmas short film, christmas animation, animated short film, superhero animation, 3d animation, kids animation, santa, aliens, original series
"""
open(f'{R}/output/{NAME}_YouTube_Description.txt', 'w').write(D); print(n, 'subtitles, film length', mm(t / 24))
