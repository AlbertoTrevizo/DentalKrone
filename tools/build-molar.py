#!/usr/bin/env python3
"""Build the display mesh from the CC0 STL; no third-party packages required."""
import json, math, struct
from pathlib import Path

root = Path(__file__).resolve().parents[1]
data = (root / 'models/source/molar-cc0.stl').read_bytes()
count, = struct.unpack_from('<I', data, 80)
vertices, faces, lookup = [], [], {}
for i in range(count):
    face = []
    for j in range(3):
        p = struct.unpack_from('<3f', data, 84 + i * 50 + 12 + j * 12)
        if p not in lookup:
            x, depth, height = p
            t = (height + 1.5164312) / 2.1692622
            crown = 1 + .27 / (1 + math.exp(-10 * (t - .58)))
            neck = 1 - .03 * math.exp(-((t - .55) / .13) ** 2)
            roots = 1 + .16 * (1 - t) ** 2
            # Give the cusps back the relief lost to the shorter height.
            cusp = .9 * max(0, t - .84) ** 1.5
            # Gently round the original square cross-section.
            x, depth = x * (1 - .10 * (abs(depth) / .49) ** 2), depth * (1 - .10 * (abs(x) / .49) ** 2)
            lookup[p] = len(vertices)
            vertices.append((x * crown * neck * roots, (height + .43) * .66 + cusp, depth * crown * neck * roots))
        face.append(lookup[p])
    faces.append([face[0], face[2], face[1]])
normals = [[0., 0., 0.] for _ in vertices]
for a, b, c in faces:
    u = [vertices[b][i] - vertices[a][i] for i in range(3)]
    v = [vertices[c][i] - vertices[a][i] for i in range(3)]
    n = (u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0])
    for index in (a, b, c):
        for k in range(3): normals[index][k] += n[k]
for n in normals:
    length = math.sqrt(sum(x*x for x in n)) or 1
    for k in range(3): n[k] /= length
positions = b''.join(struct.pack('<3f', *v) for v in vertices)
normals_data = b''.join(struct.pack('<3f', *n) for n in normals)
indices = b''.join(struct.pack('<3H', *f) for f in faces)
assert len(vertices) < 65536
binary = positions + normals_data + indices
binary += b'\0' * (-len(binary) % 4)
gltf = {'asset': {'version':'2.0', 'generator':'build-molar.py'}, 'scene':0, 'scenes':[{'nodes':[0]}], 'nodes':[{'mesh':0}], 'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1},'indices':2}]}], 'buffers':[{'byteLength':len(binary)}], 'bufferViews':[{'buffer':0,'byteOffset':0,'byteLength':len(positions),'target':34962},{'buffer':0,'byteOffset':len(positions),'byteLength':len(normals_data),'target':34962},{'buffer':0,'byteOffset':len(positions)+len(normals_data),'byteLength':len(indices),'target':34963}], 'accessors':[{'bufferView':0,'componentType':5126,'count':len(vertices),'type':'VEC3','min':[min(v[i] for v in vertices) for i in range(3)],'max':[max(v[i] for v in vertices) for i in range(3)]},{'bufferView':1,'componentType':5126,'count':len(vertices),'type':'VEC3'},{'bufferView':2,'componentType':5123,'count':len(faces)*3,'type':'SCALAR'}]}
header = json.dumps(gltf, separators=(',', ':')).encode()
header += b' ' * (-len(header) % 4)
result = struct.pack('<4sII', b'glTF', 2, 12+8+len(header)+8+len(binary)) + struct.pack('<I4s', len(header), b'JSON') + header + struct.pack('<I4s', len(binary), b'BIN\0') + binary
assert len(result) < 600_000
(root / 'models/molar.glb').write_bytes(result)
print(f'{len(vertices)} vertices, {len(faces)} triangles, {len(result)} bytes')
