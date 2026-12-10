"""Outils de modélisation partagés : on assemble des primitives (biseautées, tubes, révolutions, lofts)
dans une « Piece », qui devient un seul objet Blender à plusieurs matériaux.

Conventions communes à tous les objets du navire :
- unités en mètres, Z vers le haut, Z = 0 au niveau du sol ;
- l'empreinte au sol est centrée sur l'origine ;
- la face « avant » de l'objet (là où l'on s'assoit, où l'on se présente) regarde vers -Y ;
- largeur selon X, profondeur selon Y, hauteur selon Z.

    from construction import Piece, rot_z
    p = Piece("Fauteuil club")
    p.boite(-0.4, -0.4, 0.0, 0.4, 0.4, 0.42, "tissu_bleu_marine", biseau=0.04)
    obj = p.objet()
"""
import math
import bpy
import bmesh
from mathutils import Matrix, Vector
from materiaux import materiau


def rot_z(deg, centre=(0, 0, 0)):
    c = Vector(centre)
    return Matrix.Translation(c) @ Matrix.Rotation(math.radians(deg), 4, "Z") @ Matrix.Translation(-c)


def rot_x(deg, centre=(0, 0, 0)):
    c = Vector(centre)
    return Matrix.Translation(c) @ Matrix.Rotation(math.radians(deg), 4, "X") @ Matrix.Translation(-c)


def rot_y(deg, centre=(0, 0, 0)):
    c = Vector(centre)
    return Matrix.Translation(c) @ Matrix.Rotation(math.radians(deg), 4, "Y") @ Matrix.Translation(-c)


def translation(x=0.0, y=0.0, z=0.0):
    return Matrix.Translation((x, y, z))


def _biseauter(bm, largeur, segments, aretes=None):
    if largeur <= 0:
        return
    bmesh.ops.bevel(
        bm, geom=list(aretes if aretes is not None else bm.edges), offset=largeur, offset_type="OFFSET",
        profile_type="SUPERELLIPSE", segments=segments, profile=0.5, affect="EDGES", clamp_overlap=True,
        material=-1, loop_slide=True, mark_seam=False, mark_sharp=False, harden_normals=False,
        face_strength_mode="NONE", miter_outer="SHARP", miter_inner="SHARP", spread=0.1, vmesh_method="ADJ")


class Piece:
    """Accumulateur de géométrie. Chaque primitive reçoit un nom de matériau de materiaux.TABLE."""

    def __init__(self, nom, angle_lisse=35.0):
        self.nom = nom
        self.bm = bmesh.new()
        self.mats = []
        self.angle_lisse = angle_lisse

    # ------------------------------------------------------------ interne
    def _index(self, mat):
        if mat not in self.mats:
            self.mats.append(mat)
        return self.mats.index(mat)

    def _fusion(self, tmp, mat, transfo=None, lisse=True):
        if transfo is not None:
            bmesh.ops.transform(tmp, matrix=transfo, verts=tmp.verts)
        mi = self._index(mat)
        vm = {v: self.bm.verts.new(v.co) for v in tmp.verts}
        for f in tmp.faces:
            try:
                nf = self.bm.faces.new([vm[v] for v in f.verts])
            except ValueError:  # face en double
                continue
            nf.material_index = mi
            nf.smooth = lisse
        tmp.free()

    # ------------------------------------------------------------ primitives
    def boite(self, x0, y0, z0, x1, y1, z1, mat, biseau=0.0, segments=2, transfo=None, lisse=True):
        """Pavé aligné sur les axes, arêtes arrondies si biseau > 0 (en mètres)."""
        tmp = bmesh.new()
        bmesh.ops.create_cube(tmp, size=1.0)
        sx, sy, sz = abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)
        bmesh.ops.scale(tmp, vec=(sx, sy, sz), verts=tmp.verts)
        bmesh.ops.translate(tmp, vec=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), verts=tmp.verts)
        _biseauter(tmp, min(biseau, 0.49 * min(sx, sy, sz)), segments)
        self._fusion(tmp, mat, transfo, lisse)

    def boite_c(self, cx, cy, cz, lx, ly, lz, mat, biseau=0.0, segments=2, rz=0.0, transfo=None, lisse=True):
        """Pavé défini par son centre et ses dimensions, tourné de rz degrés autour de Z (autour de son centre)."""
        t = rot_z(rz, (cx, cy, cz)) if rz else None
        if transfo is not None:
            t = transfo @ t if t is not None else transfo
        self.boite(cx - lx / 2, cy - ly / 2, cz - lz / 2, cx + lx / 2, cy + ly / 2, cz + lz / 2, mat, biseau, segments, t, lisse)

    def cylindre(self, cx, cy, z0, z1, r, mat, n=24, r_haut=None, biseau=0.0, segments=2, transfo=None, capuchons=True, lisse=True):
        """Cylindre (ou tronc de cône si r_haut) vertical, de z0 à z1."""
        tmp = bmesh.new()
        bmesh.ops.create_cone(tmp, cap_ends=capuchons, cap_tris=False, segments=n, radius1=r,
                              radius2=r if r_haut is None else r_haut, depth=abs(z1 - z0))
        bmesh.ops.translate(tmp, vec=(cx, cy, (z0 + z1) / 2), verts=tmp.verts)
        if biseau > 0 and capuchons:
            aretes = [e for e in tmp.edges if all(len(v.link_edges) == 3 for v in e.verts) and abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6]
            _biseauter(tmp, min(biseau, 0.45 * min(r, abs(z1 - z0))), segments, aretes)
        self._fusion(tmp, mat, transfo, lisse)

    def cylindre_axe(self, p0, p1, r, mat, n=16, r1=None, capuchons=True, lisse=True):
        """Cylindre entre deux points quelconques (pieds obliques, barres, axes de roue)."""
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        L = d.length
        if L < 1e-6:
            return
        tmp = bmesh.new()
        bmesh.ops.create_cone(tmp, cap_ends=capuchons, cap_tris=False, segments=n, radius1=r,
                              radius2=r if r1 is None else r1, depth=L)
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        m = Matrix.Translation((p0 + p1) / 2) @ q.to_matrix().to_4x4()
        bmesh.ops.transform(tmp, matrix=m, verts=tmp.verts)
        self._fusion(tmp, mat, None, lisse)

    def sphere(self, cx, cy, cz, r, mat, segments=24, anneaux=12, echelle=(1, 1, 1), transfo=None):
        tmp = bmesh.new()
        bmesh.ops.create_uvsphere(tmp, u_segments=segments, v_segments=anneaux, radius=r)
        bmesh.ops.scale(tmp, vec=echelle, verts=tmp.verts)
        bmesh.ops.translate(tmp, vec=(cx, cy, cz), verts=tmp.verts)
        self._fusion(tmp, mat, transfo, True)

    def prisme(self, poly, z0, z1, mat, biseau=0.0, segments=2, transfo=None, lisse=True):
        """Extrusion verticale d'un polygone 2D [(x, y), ...] (sens quelconque, sans auto-intersection)."""
        tmp = bmesh.new()
        bas = [tmp.verts.new((x, y, z0)) for x, y in poly]
        haut = [tmp.verts.new((x, y, z1)) for x, y in poly]
        n = len(poly)
        aire = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n))
        if aire < 0:
            bas.reverse(); haut.reverse()
        tmp.faces.new(list(reversed(bas)))
        tmp.faces.new(haut)
        for i in range(n):
            j = (i + 1) % n
            tmp.faces.new([bas[i], bas[j], haut[j], haut[i]])
        _biseauter(tmp, biseau, segments)
        self._fusion(tmp, mat, transfo, lisse)

    def extrusion_profil(self, profil, x0, x1, mat, biseau=0.0, segments=2, transfo=None, lisse=True):
        """Profil 2D [(y, z), ...] extrudé selon X de x0 à x1 (accoudoirs, dossiers galbés, coques de siège)."""
        tmp = bmesh.new()
        n = len(profil)
        aire = sum(profil[i][0] * profil[(i + 1) % n][1] - profil[(i + 1) % n][0] * profil[i][1] for i in range(n))
        pts = profil if aire > 0 else list(reversed(profil))
        a = [tmp.verts.new((x0, y, z)) for y, z in pts]
        b = [tmp.verts.new((x1, y, z)) for y, z in pts]
        tmp.faces.new(list(reversed(a)) if x1 > x0 else a)
        tmp.faces.new(b if x1 > x0 else list(reversed(b)))
        for i in range(n):
            j = (i + 1) % n
            f = [a[i], a[j], b[j], b[i]]
            tmp.faces.new(f if x1 > x0 else list(reversed(f)))
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        _biseauter(tmp, biseau, segments)
        self._fusion(tmp, mat, transfo, lisse)

    def revolution(self, profil, mat, cx=0.0, cy=0.0, n=32, transfo=None, fermer_haut=True, fermer_bas=True):
        """Tour : profil [(rayon, z), ...] de bas en haut tourné autour de l'axe vertical (pieds, lampes, vasques)."""
        tmp = bmesh.new()
        anneaux = []
        for r, z in profil:
            if r < 1e-5:
                anneaux.append([tmp.verts.new((cx, cy, z))])
            else:
                anneaux.append([tmp.verts.new((cx + r * math.cos(2 * math.pi * k / n), cy + r * math.sin(2 * math.pi * k / n), z)) for k in range(n)])
        for A, B in zip(anneaux, anneaux[1:]):
            if len(A) == 1 and len(B) == 1:
                continue
            for k in range(n):
                k2 = (k + 1) % n
                if len(A) == 1:
                    tmp.faces.new([A[0], B[k], B[k2]])
                elif len(B) == 1:
                    tmp.faces.new([A[k], B[0], A[k2]])
                else:
                    tmp.faces.new([A[k], A[k2], B[k2], B[k]])
        if fermer_bas and len(anneaux[0]) > 1:
            tmp.faces.new(list(reversed(anneaux[0])))
        if fermer_haut and len(anneaux[-1]) > 1:
            tmp.faces.new(anneaux[-1])
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        self._fusion(tmp, mat, transfo, True)

    def tube(self, points, r, mat, n=10, ferme=False, capuchons=True, transfo=None):
        """Tube de rayon r le long d'une polyligne 3D (rambardes, piétements cintrés, cadres)."""
        P = [Vector(p) for p in points]
        if ferme:
            P = P + [P[0]]
        tmp = bmesh.new()
        anneaux = []
        for i, p in enumerate(P):
            if i == 0:
                t = (P[1] - P[0]).normalized()
            elif i == len(P) - 1:
                t = (P[-1] - P[-2]).normalized()
            else:
                t = ((P[i] - P[i - 1]).normalized() + (P[i + 1] - P[i]).normalized())
                t = t.normalized() if t.length > 1e-6 else (P[i + 1] - P[i]).normalized()
            ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            u = t.cross(ref).normalized()
            v = t.cross(u).normalized()
            anneaux.append([tmp.verts.new(p + r * (math.cos(2 * math.pi * j / n) * u + math.sin(2 * math.pi * j / n) * v)) for j in range(n)])
        for A, B in zip(anneaux, anneaux[1:]):
            for j in range(n):
                j2 = (j + 1) % n
                tmp.faces.new([A[j], A[j2], B[j2], B[j]])
        if capuchons and not ferme:
            tmp.faces.new(list(reversed(anneaux[0])))
            tmp.faces.new(anneaux[-1])
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        self._fusion(tmp, mat, transfo, True)

    def loft(self, sections, mat, ferme=True, capuchons=True, transfo=None, lisse=True):
        """Surface passant par des sections 3D de même nombre de points (coques, carrosseries, canopées)."""
        tmp = bmesh.new()
        anneaux = [[tmp.verts.new(Vector(p)) for p in s] for s in sections]
        n = len(sections[0])
        for A, B in zip(anneaux, anneaux[1:]):
            for j in range(n if ferme else n - 1):
                j2 = (j + 1) % n
                tmp.faces.new([A[j], A[j2], B[j2], B[j]])
        if capuchons and ferme:
            tmp.faces.new(list(reversed(anneaux[0])))
            tmp.faces.new(anneaux[-1])
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        self._fusion(tmp, mat, transfo, lisse)

    def quad(self, pts, mat, transfo=None, lisse=False):
        """Face plane (marquages, écrans, panneaux) ; pts = 3 ou 4 points 3D dans le sens trigonométrique vu de face."""
        tmp = bmesh.new()
        tmp.faces.new([tmp.verts.new(Vector(p)) for p in pts])
        self._fusion(tmp, mat, transfo, lisse)

    def ajouter(self, autre, transfo=None):
        """Fusionne une autre Piece (copie) dans celle-ci, avec une transformation éventuelle."""
        tmp = autre.bm.copy()
        if transfo is not None:
            bmesh.ops.transform(tmp, matrix=transfo, verts=tmp.verts)
        vm = {v: self.bm.verts.new(v.co) for v in tmp.verts}
        for f in tmp.faces:
            try:
                nf = self.bm.faces.new([vm[v] for v in f.verts])
            except ValueError:
                continue
            nf.material_index = self._index(autre.mats[f.material_index])
            nf.smooth = f.smooth
        tmp.free()

    def symetrie_x(self):
        """Ajoute le symétrique de toute la géométrie par rapport au plan X = 0."""
        tmp = self.bm.copy()
        bmesh.ops.scale(tmp, vec=(-1, 1, 1), verts=tmp.verts)
        bmesh.ops.reverse_faces(tmp, faces=tmp.faces)
        vm = {v: self.bm.verts.new(v.co) for v in tmp.verts}
        for f in tmp.faces:
            try:
                nf = self.bm.faces.new([vm[v] for v in f.verts])
            except ValueError:
                continue
            nf.material_index = f.material_index
            nf.smooth = f.smooth
        tmp.free()

    # ------------------------------------------------------------ sortie
    def triangles(self):
        return sum(len(f.verts) - 2 for f in self.bm.faces)

    def maillage(self, nom=None):
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-5)
        seuil = math.radians(self.angle_lisse)
        for e in self.bm.edges:
            if len(e.link_faces) == 2:
                try:
                    e.smooth = e.calc_face_angle() < seuil
                except ValueError:
                    e.smooth = False
            else:
                e.smooth = False
        me = bpy.data.meshes.new(nom or self.nom)
        self.bm.to_mesh(me)
        for m in self.mats:
            me.materials.append(materiau(m))
        me["triangles"] = sum(len(p.vertices) - 2 for p in me.polygons)
        return me

    def objet(self, collection=None, nom=None):
        me = self.maillage(nom)
        o = bpy.data.objects.new(nom or self.nom, me)
        (collection or bpy.context.scene.collection).objects.link(o)
        return o
