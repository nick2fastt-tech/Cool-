"""Character texture atlas (pixels, 2048 reference). Mirrored for the client in meta.json."""
ATLAS = 2048
RECTS = {
    'face': (0, 0, 748, 1413), 'arms': (748, 0, 778, 307), 'eye': (1526, 0, 256, 256),
    'hands': (748, 307, 602, 301), 'shins': (1350, 307, 432, 301),
    'top': (748, 612, 1300, 801), 'sleeve': (1782, 0, 266, 612),
    'shorts': (0, 1413, 900, 635), 'shoe': (900, 1413, 635, 635), 'sock': (1535, 1413, 256, 635),
    'headband': (1791, 1413, 257, 128), 'band': (1791, 1541, 257, 128), 'knee': (1791, 1669, 257, 170), 'armsleeve': (1791, 1839, 257, 209),
}
# where each skin rectangle comes from in the MakeHuman texture (x0, y0, x1, y1), y down
SKIN_SRC = {'face': (.6348, .17, 1.0, .86), 'arms': (0, 0, .76, .30), 'shins': (.10, .60, .65, .87), 'hands': (.35, .79, .77, 1.0)}
