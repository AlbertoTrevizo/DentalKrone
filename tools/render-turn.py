"""Bake a rigid molar turntable. Requires NumPy, SciPy and Pillow (build time only)."""
from pathlib import Path
import re

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from scipy.interpolate import PchipInterpolator

IMAGES = Path(__file__).resolve().parents[1] / "images"
CSS = (IMAGES.parent / "style.css").read_text()
COLS, ROWS = 12, 8
VIEWS = COLS * ROWS


def silhouette(concept, size):
    pattern = rf"\.tooth-{concept} \{{ mask-image:.*?viewBox='0 0 (\d+) (\d+)'.*?d='M([^']+)Z'"
    match = re.search(pattern, CSS)
    reference = np.array(match.groups()[:2], float)
    polygon = np.array([p.split(",") for p in match[3].split()], float)
    # A subpixel distance to the traced outline avoids terraces in the lighting.
    w, h = size
    py, px = np.mgrid[:h, :w]
    px, py = (px + .5) / w, (py + .5) / h
    inside = np.zeros(size[::-1], bool)
    distance = np.full_like(px, np.inf)
    points = polygon / reference
    for (x1, y1), (x2, y2) in zip(points, np.roll(points, -1, axis=0)):
        dx, dy = x2-x1, y2-y1
        length2 = dx*dx+dy*dy
        if length2 == 0:
            continue
        t = np.clip(((px-x1)*dx+(py-y1)*dy)/length2,0,1)
        distance = np.minimum(distance, (px-x1-t*dx)**2 + (py-y1-t*dy)**2)
        if dy:
            inside ^= ((y1>py)!=(y2>py)) & (px < x1+(py-y1)*dx/dy)
    return np.where(inside, 1, -1) * np.sqrt(distance) * w


# Root sections in image space: height, left edge, right edge.
# Each root has a fixed front-to-back position, including the roots occluded in front.
ROOTS = {
    "a": [
        (.35, [(0.38,.10,.51),(.56,.09,.44),(.68,.08,.34),(.80,.10,.26),(.90,.17,.20)]),
        (.65, [(0.38,.34,.89),(.55,.33,.74),(.68,.39,.65),(.80,.38,.58),(.90,.38,.53),(.97,.42,.46)]),
        (.28, [(0.38,.41,.88),(.55,.47,.79),(.70,.48,.72),(.80,.49,.65),(.855,.54,.58)]),
    ],
    "b": [
        (.62, [(0.36,.14,.54),(.55,.18,.49),(.70,.21,.43),(.82,.23,.40),(.93,.31,.36)]),
        (.34, [(0.36,.27,.62),(.56,.30,.58),(.72,.36,.53),(.81,.40,.50),(.873,.45,.48)]),
        (.64, [(0.36,.42,.84),(.55,.43,.76),(.72,.47,.69),(.86,.50,.67),(.97,.56,.61)]),
        (.30, [(0.36,.54,.87),(.56,.58,.82),(.74,.64,.81),(.86,.68,.77),(.907,.71,.75)]),
    ],
}


def union(a, b, radius):
    return np.maximum(a,b) + np.maximum(radius-np.abs(a-b),0)**2/(4*radius)


def surface(concept, w, h):
    n = 176
    front = silhouette(concept, (n,h)) / n
    z,x = np.mgrid[:n,:n].astype("float32")/(n-1)
    y = np.linspace(0,1,h,dtype="float32")[:,None,None]

    # Round each projected part through its depth. The zero contour at its center
    # plane is the traced outline; there are no flat extruded front/back faces.
    def rounded(part, center, depth, bevel):
        t = np.abs((z-center)/depth)
        inset = bevel*(1-np.sqrt(np.maximum(0,1-np.minimum(t,1)**2)))
        return np.minimum(part-inset, depth*(1-t))

    # The cap preserves the traced cusp silhouette above the root junction.
    field = rounded(front[:,None,:], .5, .33, .37)
    belly = np.sqrt(((x-.50)/.46)**2 + ((z-.5)/.39)**2 +
                    (np.maximum(y-.37,0)/.32)**2)
    field = np.minimum(field,(1-belly)*.31)
    for center, sections in ROOTS[concept]:
        knots,left,right = np.array(sections).T
        sample_y = np.clip(y,knots[0],knots[-1])
        lo = PchipInterpolator(knots,left)(sample_y)
        hi = PchipInterpolator(knots,right)(sample_y)
        half = (hi-lo)/2
        # Let the upper ends emerge from inside the crown, and round each tip.
        grow = np.clip((y-.25)/.30,0,1)
        grow = grow*grow*(3-2*grow)
        tip = np.clip((knots[-1]-y)/.055,0,1)
        radius = np.maximum(.001,half*grow*np.sqrt(tip*(2-tip)))
        cx = (hi+lo)/2
        spread = np.clip((y-.28)/.41,0,1)
        cz = .5 + (center-.5)*spread*spread*(3-2*spread)
        ellipse = np.sqrt(((x-cx)/radius)**2 + ((z-cz)/(.90*radius))**2)
        root = np.minimum((1-ellipse)*radius, front[:,None,:])
        field = union(field,root,.059)
    # The front contour is shared by the still and turn. Keep intersections soft
    # inside the tooth while limiting any expansion beyond the reference enamel.
    field = np.minimum(field,front[:,None,:])
    field = gaussian_filter(field.astype("float32"),(1.3,.85,.85))
    # Extract closed cross-section edges; neighboring sections share surface normals.
    gy, gz, gx = np.gradient(gaussian_filter(field, (5, 1.6, 1.6)), 1, w/n, w/n)
    starts, ends, normals, decal_weights = [], [], [], []
    for row, plane in enumerate(field):
        corners = [plane[:-1,:-1],plane[:-1,1:],plane[1:,1:],plane[1:,:-1]]
        coords = [(0,0),(1,0),(1,1),(0,1)]
        points = []
        for i, a in enumerate(corners):
            j = (i+1)%4
            b = corners[j]
            zi, xi = np.nonzero((a>0)!=(b>0))
            t = a[zi,xi]/(a[zi,xi]-b[zi,xi])
            px = xi + coords[i][0] + t*(coords[j][0]-coords[i][0])
            pz = zi + coords[i][1] + t*(coords[j][1]-coords[i][1])
            points.append(np.column_stack((zi*n+xi, px, pz)))
        pts = np.concatenate(points)
        if not len(pts):
            continue
        pts = pts[np.argsort(pts[:,0], kind="stable")][:,1:]
        pairs = pts.reshape(-1,2,2)
        center = pairs.mean(axis=1)
        sample = np.stack([center[:,1],center[:,0]])
        normal = np.column_stack([map_coordinates(g[row], sample,order=1) for g in (gx,gy,gz)])
        normals.append(-normal / np.maximum(np.linalg.norm(normal,axis=1,keepdims=True),1e-8))
        # Occluded front-facing roots must not inherit a second copy of the front decal.
        nearest_z = n-1-np.argmax(plane[::-1,:]>0,axis=0)
        surface_z = np.interp(center[:,0], np.arange(n), nearest_z)
        decal_weights.append(np.clip(1-(surface_z-center[:,1])/5,0,1))
        for end, out in [(0,starts),(1,ends)]:
            out.append(np.column_stack((pairs[:,end,0]*w/(n-1)-w/2,
                                        np.full(len(center),row),pairs[:,end,1]*w/(n-1)-w/2)))
    return tuple(np.concatenate(values) for values in (starts, ends, normals, decal_weights))


def render(concept, scan_file, w, h):
    starts, ends, normals, decal_weights = surface(concept,w,h)
    nx,ny,nz = normals.T
    def texture(name):
        return np.array(Image.open(IMAGES/name).convert("RGB").resize((w,h),Image.Resampling.LANCZOS))
    scan = texture(scan_file)
    front_dist = silhouette(concept,(w,h))
    _,nearest_front = distance_transform_edt(front_dist<2,return_indices=True)
    scan = scan[tuple(nearest_front)]
    dark, bright, meridians, rings = (
        ([0, 65, 118], [75, 223, 248], 44, 30) if concept == "a" else
        ([43, 127, 164], [176, 249, 255], 76, 46)
    )
    dark, bright = np.array(dark), np.array(bright)
    sheet = Image.new("RGBA",(COLS*w,ROWS*h))
    for frame in range(VIEWS):
        t = frame/(VIEWS-1)
        # Bake easing into the samples, so playback advances uniformly through them.
        angle = 2*np.pi*(t-np.sin(2*np.pi*t)/(2*np.pi)*.45)
        c,s = np.cos(angle),np.sin(angle)
        def project(pts):
            x,_,z=pts.T
            return w/2+x*c+z*s, -x*s+z*c
        u1,z1=project(starts)
        u2,z2=project(ends)
        l=np.maximum(0,np.ceil(np.minimum(u1,u2))).astype(int)
        r=np.minimum(w-1,np.ceil(np.maximum(u1,u2))-1).astype(int)
        count=np.maximum(0,r-l+1)
        k=np.repeat(np.arange(len(count)),count)
        px=np.arange(len(k))+(l+count-count.cumsum())[k]
        a=(px-u1[k])/(u2[k]-u1[k])
        pix=starts[k,1].astype(int)*w+px
        depth=(z1[k]+a*(z2-z1)[k]).astype('float32')
        buf=np.full(w*h,-np.inf,'float32')
        np.maximum.at(buf,pix,depth)
        keep=depth==buf[pix]
        k,a=k[keep],a[keep,None]
        pos=starts[k]+a*(ends[k]-starts[k])
        x, y, z = pos.T
        angle_uv = np.arctan2(x, z)
        u = meridians * angle_uv / (2*np.pi) + .33*np.sin(6*y/h)
        v = rings*y/h + .65*np.cos(2*angle_uv)*np.sin(np.pi*y/h)
        # Both coordinates are fixed to the tooth, so the lines follow it on rewind too.
        line_distance = np.minimum(np.abs(u-np.rint(u)), np.abs(v-np.rint(v)))
        wire = np.exp(-(line_distance/.065)**2)
        normal_x = c*nx[k] + s*nz[k]
        normal_z = c*nz[k] - s*nx[k]
        light = np.clip(-.42*normal_x - .52*ny[k] + .67*normal_z, 0, 1)
        rim = (1-np.clip(normal_z, 0, 1))**3
        body = dark + light[:,None]*np.array([19,38,40]) + rim[:,None]*np.array([38,62,60])
        mesh_color = body + wire[:,None]*(bright-body)
        facing = (np.clip(nz[k]*4,0,1)*decal_weights[k])[:,None]
        coords = np.stack((y, x+w/2))
        front = np.column_stack([map_coordinates(channel,coords,order=1,mode="nearest")
                                 for channel in scan.transpose(2,0,1)])
        color = front*facing + mesh_color*(1-facing)
        rgba=np.zeros((h*w,4),np.uint8)
        rgba[pix[keep],:3]=np.clip(color,0,255).astype(np.uint8)
        rgba[pix[keep],3]=255
        tile=Image.fromarray(rgba.reshape(h,w,4))
        sheet.paste(tile,(frame%COLS*w,frame//COLS*h))
    sheet.save(IMAGES/f"turn-{concept}.webp",quality=88,method=4)


if __name__=="__main__":
    render("a","scan-completo.jpg",384,449)
    render("b","krone-completo.jpg",392,435)
