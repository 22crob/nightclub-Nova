"""Turn the KayKit pack into small self-contained .glb files in shop/assets.

Usage: python3 -I scripts/pack_models.py <unzipped KayKit_Adventurers_2.0_FREE folder> assets
Textures are stored as data: URIs so the page never has to fetch anything.
The animation files lose their mannequin meshes (only the skeleton is needed).
"""
import base64, json, struct, sys
from pathlib import Path

src, out = Path(sys.argv[1]), Path(sys.argv[2])
CHARS = ['Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded', 'Ranger']


def read_glb(p):
    b = p.read_bytes()
    n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n]), b[28 + n:]


def write_glb(p, j, data):
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    data += b'\0' * (-len(data) % 4)
    p.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(data))
                  + struct.pack('<I4s', len(js), b'JSON') + js
                  + struct.pack('<I4s', len(data), b'BIN\0') + data)


def compact(j, data):
    """Keep only the buffer views still in use."""
    used = sorted({a['bufferView'] for a in j['accessors'] if 'bufferView' in a})
    blob, views, remap = b'', [], {}
    for i in used:
        v = dict(j['bufferViews'][i])
        o = v.get('byteOffset', 0)
        blob += b'\0' * (-len(blob) % 4)
        remap[i] = len(views)
        views.append({**v, 'buffer': 0, 'byteOffset': len(blob)})
        blob += data[o:o + v['byteLength']]
    for a in j['accessors']:
        if 'bufferView' in a:
            a['bufferView'] = remap[a['bufferView']]
    j['bufferViews'] = views
    j['buffers'] = [{'byteLength': len(blob)}]
    return blob


def inline_images(j, data, folder):
    for im in j.get('images', []):
        if 'bufferView' in im:
            v = j['bufferViews'][im.pop('bufferView')]
            png = data[v.get('byteOffset', 0):][:v['byteLength']]
        else:
            png = (folder / im['uri']).read_bytes()
        im['uri'] = 'data:image/png;base64,' + base64.b64encode(png).decode()
        im.pop('mimeType', None)


out.mkdir(exist_ok=True)
for name in CHARS:
    p = src / 'Characters/gltf' / f'{name}.glb'
    j, d = read_glb(p)
    inline_images(j, d, p.parent)
    write_glb(out / f'char_{name}.glb', j, compact(j, d))

for name in ['General', 'MovementBasic']:
    j, d = read_glb(src / 'Animations/gltf/Rig_Medium' / f'Rig_Medium_{name}.glb')
    for n in j['nodes']:
        n.pop('mesh', None)
        n.pop('skin', None)
    for k in ['meshes', 'skins', 'materials', 'textures', 'images', 'samplers']:
        j.pop(k, None)
    keep = sorted({s[k] for a in j['animations'] for s in a['samplers'] for k in ('input', 'output')})
    remap = {o: i for i, o in enumerate(keep)}
    j['accessors'] = [j['accessors'][i] for i in keep]
    for a in j['animations']:
        for s in a['samplers']:
            s['input'], s['output'] = remap[s['input']], remap[s['output']]
    write_glb(out / f'anim_{name}.glb', j, compact(j, d))

for p in sorted((src / 'Assets/gltf').glob('*.gltf')):
    j = json.loads(p.read_text())
    d = (p.parent / j['buffers'][0]['uri']).read_bytes()
    inline_images(j, d, p.parent)
    write_glb(out / f'item_{p.stem}.glb', j, compact(j, d))
