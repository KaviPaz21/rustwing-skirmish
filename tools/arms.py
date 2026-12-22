"""Second set of weapons: turns CC0 OpenGameArt models (.blend, .fbx, .obj, .gltf) the same way round, in metres, split into body, magazine and bolt. Needs bpy. Then run arms.mjs."""
import bpy,sys,math,os
from mathutils import Matrix,Vector
S='/tmp/w/src/';O='/tmp/w/out/';which=sys.argv[1]
def load(f):
    e=f.rsplit('.',1)[1].lower()
    if e=='blend':bpy.ops.wm.open_mainfile(filepath=S+f,use_scripts=False)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        dict(glb=bpy.ops.import_scene.gltf,gltf=bpy.ops.import_scene.gltf,fbx=bpy.ops.import_scene.fbx,obj=bpy.ops.wm.obj_import)[e](filepath=S+f)
def flat(name,c,m,r):
    M=bpy.data.materials.new(name);M.use_nodes=True;b=M.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*c,1);b.inputs['Metallic'].default_value=m;b.inputs['Roughness'].default_value=r;return M
def texm(name,col,nor=None,m=0,r=.5):
    M=flat(name,(1,1,1),m,r);t=M.node_tree;b=t.nodes['Principled BSDF']
    def im(i,srgb):
        n=t.nodes.new('ShaderNodeTexImage');n.image=i if not isinstance(i,str) else bpy.data.images.load(S+i);n.image.colorspace_settings.name='sRGB' if srgb else 'Non-Color';return n
    t.links.new(im(col,1).outputs[0],b.inputs['Base Color'])
    if nor:q=t.nodes.new('ShaderNodeNormalMap');t.links.new(im(nor,0).outputs[0],q.inputs['Color']);t.links.new(q.outputs[0],b.inputs['Normal'])
    return M
def bake(o):
    d=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(d);me=bpy.data.meshes.new_from_object(e,preserve_all_data_layers=True,depsgraph=d);me.transform(o.matrix_world);return me
# groups: {node:[object names]}, turn: degrees about Z so the barrel points along +Y
def out(name,groups,turn,scale,centre=None,tris=9000,pivot={},matf=None,pre={}):
    objs={o.name:o for o in bpy.context.scene.objects if o.type=='MESH'};R=Matrix.Rotation(math.radians(turn),4,'Z');new=[]
    ms={g:[(n,bake(objs[n])) for n in L if n in objs] for g,L in groups.items()}
    for g,L in groups.items():
        for n in L:
            if n not in objs:print('MISSING',n)
    pts=[v.co for L in ms.values() for _,m in L for v in m.vertices];c=centre or Vector([(min(p[i] for p in pts)+max(p[i] for p in pts))/2 for i in range(3)])
    if centre is None:print(name,'centre',c)
    T=Matrix.Scale(scale,4)@R@Matrix.Translation(-Vector(c));tot=sum(len(p.vertices)-2 for L in ms.values() for _,m in L for p in m.polygons)
    sc=bpy.data.scenes.new('out')
    for g,L in ms.items():
        obs=[]
        for n,m in L:
            if g in pre:m.transform(pre[g])
            m.transform(T);o=bpy.data.objects.new(n+'_x',m);sc.collection.objects.link(o)
            if matf:
                for i,s in enumerate(m.materials):m.materials[i]=matf(s,n)
                if not len(m.materials):m.materials.append(matf(None,n))
            obs.append(o)
        bpy.context.window.scene=sc
        for o in sc.objects:o.select_set(o in obs)
        sc.view_layers[0].objects.active=obs[0]
        if len(obs)>1:bpy.ops.object.join()
        o=obs[0];o.name=g;o.data.name=g
        if tot>tris:
            k=o.modifiers.new('d','DECIMATE');k.ratio=tris/tot
        if g in pivot:
            q=T@Vector(pivot[g]);o.data.transform(Matrix.Translation(-q));o.location=q
    b=[(o.matrix_basis@Vector(v)) for o in sc.objects for v in o.bound_box];print(name,'tris',tot,'min',[round(min(p[i] for p in b),4) for i in range(3)],'max',[round(max(p[i] for p in b),4) for i in range(3)])
    for g in ms:
        o=sc.objects[g];b=[(o.matrix_basis@Vector(v)) for v in o.bound_box];print('   ',g,[round(min(p[i] for p in b),4) for i in range(3)],[round(max(p[i] for p in b),4) for i in range(3)])
    bpy.ops.export_scene.gltf(filepath=O+name+'.glb',use_active_scene=True,export_apply=True,export_animations=False,export_yup=True)
if which=='ak':load('ak/ak/ak_0/GLTF/AK.gltf');out('ak',{'body':['AK','Lock','Trigger'],'bolt':['Bolt'],'mag':['Magazine.001']},90,1,Vector((0,-.0015,0)))
if which=='colt':load('p5/pistol-5/pistolfbxgltftexturesblend_1/GLTF/Pistol.gltf');out('colt',{'body':['Pistol_Frame','Pistol_Barrel','Pistol_Hammer','Pistol_Trigger'],'bolt':['Pistol_Slide','Pistol_Slide4'],'mag':['Pistol_Magazine.001']},90,1,Vector((0,0,0)))
if which=='magnum':
    load('rev/revolver-game-asset/revolver_fbx_gltf_blend_textures/GLTF/RevolverExport.gltf');P=Vector((.098,.002,.045));A=Matrix.Translation(P)@Matrix.Rotation(math.radians(90),4,'X')@Matrix.Translation(-P)
    out('magnum',{'body':['REV_Frame','REV_Handle','REV_Trigger'],'bolt':['Hammer'],'mag':['REV_Cylinder','LOW_CHamberLock','LOW_CHamberRotate']+[f'357 Bullet.00{i}' for i in range(1,7)]},90,1,Vector((0,.002,0)),pivot={'mag':P,'bolt':(.045,.002,.075)},pre={'mag':A})
if which=='lever':
    load('hunt/hunting-rifle/Hunting Rifle New  Spec_0/Hunting Rifle.fbx');M=texm('lever',bpy.data.images[0],m=.25,r=.5);out('lever',{'body':['Hunting Rifle']},-90,.525,Vector((0,0,0)),matf=lambda s,n:M)
if which=='sawn':
    load('db/double-barrel-shotgun/Shotgun_1/Shotgun/doubleBarrel.obj');w=flat('wood_a',(.13,.05,.02),0,.5);k=flat('metal_a',(.07,.07,.075),.9,.34)
    out('sawn',{'body':['Circle.004_Circle.001','Cylinder.007_Cylinder.008'],'mag':['Cylinder']},90,.14,Vector((0,.106,0)),pivot={'mag':(-.45,.106,-.02)},matf=lambda s,n:w if s and s.name.startswith('Wood') else k)
if which=='heavy':
    load('ksr/sniper-rifle-ksr-29/ksr-29.blend');I=bpy.data.images;M=texm('heavy',I['Sniper_KSR_29_Col_3.png'],I['untitled.001'],m=.35,r=.45)
    for o in bpy.context.scene.objects:
        for m in o.modifiers:
            if m.type=='SUBSURF':m.levels=m.render_levels=1
    out('heavy',{'body':['Cube','Cube.003','Cube.001','Cube.004']},90,.138,Vector((0,0,0)),tris=12000,matf=lambda s,n:M)
if which=='rpg':
    load('rpg/low-poly-rocket-launcher/rocket_launcher_0/rocket_launcher.blend');D='rpg/low-poly-rocket-launcher/rocket_launcher_0/tex/';a=texm('launcher',D+'launcher_diffuse.png',m=.2,r=.5);b=texm('rocket',D+'rocket_diffuse.png',m=.2,r=.5)
    out('rpg',{'body':['launcher'],'mag':['rocket']},-90,.211,Vector((0,0,0)),matf=lambda s,n:b if n=='rocket' else a)
if which=='pdw':
    load('utar/smg/smg.blend')
    for o in bpy.context.scene.objects:
        for m in list(o.modifiers):
            if m.type in('SUBSURF','NODES') :o.modifiers.remove(m)
            elif m.type=='BEVEL':o.modifiers.remove(m)
    for m in bpy.data.materials:
        if m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type=='BSDF_PRINCIPLED':print('MAT',m.name,[round(x,3) for x in n.inputs['Base Color'].default_value],n.inputs['Metallic'].default_value,n.inputs['Roughness'].default_value)
    C={'Material.001':('metal_1',(.035,.035,.038),.2,.5),'Material.002':('metal_2',(.05,.05,.055),.8,.35),'Material.003':('metal_3',(.022,.022,.024),.25,.55),'Material.004':('other_4',(.17,.135,.085),0,.62),'Material.005':('other_5',(.3,.05,.02),0,.5),'Material.006':('other_6',(.3,.28,.2),0,.5)};F={}
    def mf(s,n):
        k=s.name if s and s.name in C else 'Material.003';return F.setdefault(k,flat(*C[k]))
    A=[o.name for o in bpy.context.scene.objects if o.type=='MESH' and o.name not in('Plane.068','Plane.069')];G=[f'Plane.06{i}' for i in (3,4,5,6,7)]
    out('pdw',{'body':[a for a in A if a not in G+['Cube.003']],'mag':G,'bolt':['Cube.003']},180,.088,Vector((.22,0,0)),tris=30000,matf=mf)
if which=='scope':
    load('scope/rifle-scope/scope.blend');I=bpy.data.images;out('scope',{'body':['Scope']},0,1,Vector((0,0,0)),tris=2500)
if which=='mk2':load('mk2/mk2-grenade/mk2_grenade/mk2_grenade.glb');out('mk2',{'body':['GrenadeBody','GrenadeTop','GrenadePin','GrenadeRing','GrenadeSwitch']},0,1,Vector((0,0,0)),tris=2600)
if which in('smoke','flash'):
    load('gr/high-poly-grenades-flashbang-frag-grenade-smoke-grenade-no-textures/Grenades.obj');st=flat('metal_s',(.25,.25,.24),.9,.4);a=flat('metal_o',(.055,.07,.035),.2,.5) if which=='smoke' else flat('metal_g',(.16,.17,.17),.7,.42);b=flat('metal_k',(.03,.03,.03),.5,.5)
    if which=='smoke':out('smoke',{'body':['Cylinder.001','Cylinder.002','Cube.001_Cube.002','Torus.000_Torus.003']},0,.043,Vector((-2.2,0,.95)),tris=2200,matf=lambda s,n:a if n=='Cylinder.001' else st)
    else:out('flash',{'body':['Cylinder.003','Cylinder.004','Cylinder.005','Cylinder.006','Cube.002_Cube.003','Torus.001_Torus.004']},0,.04,Vector((2.07,0,1.6)),tris=2200,matf=lambda s,n:a if n=='Cylinder.003' else b if n in('Cylinder.004','Cylinder.005') else st)
