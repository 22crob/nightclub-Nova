"""Writes the three menu mockup stylesheets (fonts and textures inlined)."""
import base64, urllib.parse
from pathlib import Path
here = Path(__file__).parent
F = here.parent / 'node_modules/@fontsource'

def font(name, file, weight):
    b = base64.b64encode((F / file).read_bytes()).decode()
    return f"@font-face{{font-family:'{name}';font-weight:{weight};src:url(data:font/woff2;base64,{b})}}\n"
cinzel = ''.join(font('Cinzel', f'cinzel/files/cinzel-latin-{w}-normal.woff2', w) for w in (600, 700))
fell = font('Fell', 'im-fell-english/files/im-fell-english-latin-400-normal.woff2', '400 800')
gotisch = ''.join(font('Gotisch', f'grenze-gotisch/files/grenze-gotisch-latin-{w}-normal.woff2', w) for w in (600, 700))
pirata = font('Pirata', 'pirata-one/files/pirata-one-latin-400-normal.woff2', '400 800')

svg = lambda s: 'url("data:image/svg+xml,' + urllib.parse.quote(s) + '")'
def grain(base, light, freq, depth, size=320, octaves=4):
    """A lit, bumpy surface: stone, leather or beaten iron depending on the numbers."""
    return svg(f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}"><filter id="f" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="{freq}" numOctaves="{octaves}" stitchTiles="stitch" seed="4"/><feDiffuseLighting lighting-color="{light}" surfaceScale="{depth}"><feDistantLight azimuth="235" elevation="58"/></feDiffuseLighting></filter><rect width="100%" height="100%" fill="{base}"/><rect width="100%" height="100%" filter="url(#f)" style="mix-blend-mode:multiply"/></svg>')
def coin(rim, face, dark, mark):
    """A worn, hand-struck coin: uneven edge, beaded ring, stamped mark."""
    edge = 'M50 3 72 7 88 20 97 41 95 63 84 82 66 95 44 97 22 89 8 72 3 50 8 28 24 11Z'
    beads = ''.join(f'<circle cx="50" cy="14.5" r="2.4" fill="{dark}" transform="rotate({i*20} 50 50)"/>' for i in range(18))
    return svg(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="{edge}" fill="{dark}"/><path d="{edge}" fill="{rim}" transform="translate(4 3) scale(.92)"/>{beads}<circle cx="50" cy="50" r="29" fill="{face}" stroke="{dark}" stroke-width="2.5"/><g fill="{dark}">{mark}</g></svg>')
CROWN = '<path d="M31 62 28 38l12 10 10-16 10 16 12-10-3 24zM32 65h36v5H32z"/>'
CROSS = '<path d="M46 28h8l-2 18 18-2v8l-18-2 2 20h-8l2-20-18 2v-8l18 2z"/>'
LION = '<path d="M50 29 69 35v17c0 10-8 16-19 21-11-5-19-11-19-21V35zM47 38v11H37v5h10v11h6V54h10v-5H53V38z" fill-rule="evenodd"/>'

shared = """
#dock{gap:0}#dock button{border-radius:0}
.bar{border-radius:0;height:9px}.bar i{border-radius:0}
button{border-radius:3px}
.toast,.bubble{border-radius:3px}
"""

# ---------------------------------------------------------------- A: iron armory
iron = grain('#2b2f36', '#ffffff', 0.035, 2.2)
plate = grain('#3b4048', '#ffffff', 0.9, 0.7, 200, 2)
rivet = lambda c='#8d949e': ','.join(f'radial-gradient(circle at {x} {y},{c} 0 2px,#14161a 2.5px 4px,transparent 4.5px)' for x in ('9px', 'calc(100% - 9px)') for y in ('9px', 'calc(100% - 9px)'))
armory = cinzel + shared + f"""
:root{{--paper:#d9dde2;--ink:#d9dde2;--gold:#d8b25a;--edge:#0e1013;--bad:#e2705f}}
body{{font-family:'Alegreya Sans',sans-serif}}
h2,h3,#open,#panel h3{{font-family:Cinzel,serif;font-weight:700}}
.gold{{background:{coin('#b8975a','#a5834a','#4a3516',CROSS)} center/contain no-repeat;box-shadow:none;border-radius:0;width:1em;height:1em;vertical-align:-.16em}}
#till,#notes,#action,#music{{background:{rivet()},{iron};border:2px solid var(--edge);border-radius:3px;box-shadow:inset 0 0 0 2px #59616c,inset 0 0 0 3px #15171b,0 6px 18px #000a;padding:14px 20px}}
#music{{top:166px;padding:0 20px;color:var(--paper)}}
#money{{font-family:Cinzel,serif;color:#ecd9a4;text-shadow:0 2px 2px #000}}
.bar{{background:#0d0f12;box-shadow:inset 0 1px 3px #000}}.bar i{{background:linear-gradient(#b23a34,#74191a)}}
#dock{{background:{iron};padding:8px;border:2px solid var(--edge);border-radius:3px;box-shadow:inset 0 0 0 2px #59616c,inset 0 0 0 3px #15171b,0 6px 18px #000a;gap:6px}}
button,#dock button{{color:#e3e6ea;background:{plate};border:1px solid #0e1013;box-shadow:inset 0 1px 0 #7d8692,inset 0 -2px 0 #1a1c20;text-shadow:0 1px 1px #000}}
button:hover:not(:disabled){{background:{plate};filter:brightness(1.25)}}
#dock .on,.tabs .on{{background:linear-gradient(#8f2a28,#5c1416);color:#f7e6c4;box-shadow:inset 0 0 0 1px #c9685a}}
button.go,#dock .go{{background:linear-gradient(#8f2a28,#5c1416);color:#f7e6c4;box-shadow:inset 0 0 0 1px #b8975a,inset 0 0 0 2px #3b0c0d}}
button.go:hover:not(:disabled){{background:linear-gradient(#a53330,#6b181a)}}
#panel{{background:#1d2025;border:2px solid var(--edge);border-radius:3px;box-shadow:inset 0 0 0 2px #59616c,0 10px 30px #000c;color-scheme:dark}}
#panel header{{background:{rivet()},{iron};border-bottom:2px solid #0e1013;box-shadow:inset 0 0 0 2px #59616c;padding:10px 12px 10px 24px}}
#panel header button{{background:none;border:0;box-shadow:none}}
#panelBody,#reportCard{{background:linear-gradient(#1b1e23e0,#1b1e23e0),{iron}}}
#panel h3{{color:#ecd9a4;font-size:19px}}.row,.hire,.up,.sums div{{border-color:#454b55}}
.row.hot{{background:#7a20203d;box-shadow:inset 3px 0 #b23a34}}
.good,.done,.big{{color:#a9c792}}.warn{{color:#dfb35c}}.card{{background:#2a2e35;box-shadow:inset 0 0 0 1px #59616c}}
#reportCard{{border:2px solid var(--edge);border-radius:3px;box-shadow:inset 0 0 0 2px #59616c,0 14px 40px #000}}
.big{{font-family:Cinzel,serif}}.chart i{{background:#8f2a28;border-radius:0}}
.bubble{{background:#d9d3c3;color:#211c18}}.toast{{background:#8f2a28;color:#f7e6c4}}
"""

# ---------------------------------------------------------------- B: leather tome
leather = grain('#3a1d14', '#ffe9d8', 0.16, 1.5, 260)
vellum = grain('#d8c194', '#fffaf0', 0.018, 1.1, 420, 5)
tooling = 'box-shadow:inset 0 0 0 3px #1c0c07,inset 0 0 0 4px #a8833f,inset 0 0 0 7px #2a130c,inset 0 0 0 8px #7d5f2c,0 8px 22px #000a'
tome = fell + gotisch + shared + f"""
:root{{--paper:#e6d3a8;--ink:#2a1710;--gold:#caa04c;--edge:#1c0c07;--bad:#8d1f1a}}
body{{font-family:Fell,serif;font-size:17px}}button{{font-family:Fell,serif;font-size:17px}}
h2,h3,#open,#panel h3{{font-family:Gotisch,serif;font-weight:700}}#panel h3 span{{font-family:Fell,serif;font-size:16px}}
.gold{{background:{coin('#c39a4a','#b2883b','#5b3d12',CROWN)} center/contain no-repeat;box-shadow:none;border-radius:0;width:1.05em;height:1.05em;vertical-align:-.18em}}
#till,#notes,#action,#dock,#music{{background:{leather};border:1px solid var(--edge);border-radius:5px;{tooling};padding:16px 20px}}
#music{{top:172px;padding:0 20px;min-height:44px;color:var(--paper)}}
#money{{font-family:Gotisch,serif;font-weight:600;color:#e9c878;font-size:38px;text-shadow:0 2px 2px #0008}}
.bar{{background:#170a06;box-shadow:inset 0 0 0 1px #7d5f2c}}.bar i{{background:#b98d3e}}
#dock{{padding:14px;gap:8px}}
button,#dock button{{color:#e6d3a8;background:#2a130ccc;border:1px solid #a8833f;box-shadow:inset 0 0 0 2px #1c0c07}}
button:hover:not(:disabled){{background:#4a2418}}
#dock .on,.tabs .on{{background:#a8833f;color:#1f0e08}}
button.go,#dock .go{{color:#f8e3bd;background:radial-gradient(circle at 40% 25%,#a83128,#6e1411 75%);border:1px solid #3c0907;box-shadow:inset 0 0 0 2px #84201a,inset 0 0 0 3px #4f0d0a}}
button.go:hover:not(:disabled){{background:radial-gradient(circle at 40% 25%,#bd3a30,#7d1814 75%)}}
#panel{{border:12px solid #3a1d14;border-image:none;border-radius:6px;outline:1px solid #a8833f;outline-offset:-7px;background:{vellum};box-shadow:0 10px 30px #000c}}
#panel header{{background:none;border-bottom:3px double #6b4522;margin:0 14px;padding:6px 0}}#panel header h2{{color:#7a1b16;font-size:31px}}
#panel header button{{background:none;border:0;box-shadow:none;color:#2a1710}}
#panelBody{{box-shadow:inset 0 0 60px #6b452240}}
#panel h3{{font-size:25px;color:#7a1b16}}.row,.hire,.up,.sums div{{border-color:#6b452266}}
.row.hot{{background:#a8833f42}}.what b{{font-size:19px;font-weight:400}}b{{font-weight:400}}
#panel button:not(.go):not(.on):not(.quiet):not([data-act=close]),.card{{color:#2a1710;background:#c5a56c66;border:1px solid #6b4522;box-shadow:none}}
.good,.done,.big{{color:#37531f}}.warn{{color:#7c4a08}}
#reportCard{{border:14px solid #3a1d14;border-radius:6px;outline:1px solid #a8833f;outline-offset:-8px;background:{vellum};box-shadow:0 14px 40px #000}}#reportCard h2,#reportCard h3{{color:#7a1b16;font-size:30px}}
.big{{font-family:Gotisch,serif;font-weight:600;font-size:50px}}.chart i{{background:#7a1b16;border-radius:0}}
.bubble{{background:#e0cb9c;color:#2a1710}}.toast{{background:#6e1411;color:#f8e3bd}}
"""

# ---------------------------------------------------------------- C: castle stone and banner
stone = grain('#55524f', '#fff4e6', 0.055, 2.6, 300)
def blocks(mortar='#1e1c1c'):
    return f'linear-gradient({mortar} 2px,transparent 2px) 0 0/100% 34px,' \
           f'linear-gradient(90deg,{mortar} 2px,transparent 2px) 0 0/84px 68px,linear-gradient(90deg,{mortar} 2px,transparent 2px) 42px 34px/84px 68px'
cloth = grain('#1c2544', '#ffffff', '0.5 0.04', 0.8, 220, 2)
red = grain('#571418', '#ffffff', '0.5 0.04', 0.8, 220, 2)
dark = grain('#242226', '#fff4e6', 0.055, 2.2, 300)
castle = pirata + cinzel + shared + f"""
:root{{--paper:#e4dccb;--ink:#e4dccb;--gold:#d4ad55;--edge:#131114;--bad:#e27a62}}
body{{font-family:'Alegreya Sans',sans-serif}}
h2,h3,#open,#panel h3{{font-family:Pirata,serif;font-weight:400;letter-spacing:.02em}}
.gold{{background:{coin('#c2a05c','#ad8a45','#4d3814',LION)} center/contain no-repeat;box-shadow:none;border-radius:0;width:1.05em;height:1.05em;vertical-align:-.18em}}
#till,#notes{{background:{cloth};border:0;border-radius:0;box-shadow:inset 0 0 0 3px #131114,inset 0 0 0 5px #b08d43,0 8px 20px #000a;padding:16px 22px 18px}}
#till{{top:0;padding:20px 22px 40px;clip-path:polygon(0 0,100% 0,100% calc(100% - 26px),50% 100%,0 calc(100% - 26px))}}#notes{{top:0}}
#money{{font-family:Pirata,serif;font-weight:400;color:#ecd08a;font-size:40px}}
.bar{{background:#0c1020;box-shadow:inset 0 0 0 1px #b08d4388}}.bar i{{background:#b08d43}}
#dock,#action,#music{{background:{blocks()},{stone};border:3px solid var(--edge);border-radius:0;box-shadow:0 8px 22px #000b}}
#dock{{padding:12px;gap:8px}}#music{{top:186px;min-height:42px;color:#f0e8d8;text-shadow:0 1px 3px #000}}
button,#dock button{{color:#eee5d2;background:#242226;border:1px solid #0d0c0e;box-shadow:inset 0 0 0 1px #6b655c}}
button:hover:not(:disabled){{background:#38343a}}
#dock .on,.tabs .on{{background:{cloth};color:#ecd08a;box-shadow:inset 0 0 0 2px #b08d43}}
button.go,#dock .go{{background:{red};color:#f3ddb0;box-shadow:inset 0 0 0 2px #b08d43}}
button.go:hover:not(:disabled){{background:{red};filter:brightness(1.3)}}
#panel,#reportCard{{background:{dark};border:14px solid;border-image:{stone} 40 round;border-radius:0;box-shadow:0 0 0 3px var(--edge),inset 0 0 0 3px var(--edge),0 12px 32px #000c;color-scheme:dark}}
#panel header{{background:{cloth};box-shadow:inset 0 0 0 3px #131114,inset 0 0 0 5px #b08d43;padding:8px 12px 8px 20px}}#panel header h2{{color:#ecd08a;font-size:32px}}
#panel header button{{background:none;border:0;box-shadow:none}}
#panel h3{{font-size:27px;color:#ecd08a}}.row,.hire,.up,.sums div{{border-color:#57514a}}
.row.hot{{background:#1c254499;box-shadow:inset 3px 0 #b08d43}}.card{{background:#2f2c31}}
.good,.done,.big{{color:#b1c98e}}.warn{{color:#e0b45c}}
#reportCard h2,#reportCard h3{{color:#ecd08a;font-size:32px}}.big{{font-family:Pirata,serif;font-weight:400;font-size:52px}}.chart i{{background:{red};border-radius:0;box-shadow:inset 0 0 0 1px #b08d43}}
.bubble{{background:#ddd2ba;color:#211c18}}.toast{{background:#571418;color:#f3ddb0}}
"""
for name, css in dict(armory=armory, tome=tome, castle=castle).items():
    (here / f'{name}.css').write_text(css)
