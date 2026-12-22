"""Direct sun only, added to textured room irradiance, from a cat's eye."""
import bpy,subprocess
from kit import *
shots={
'01-galley':((1.98,.55,.56),(1.59,1.05,-3.23)),
'02-dining':((1.48,.54,-1.18),(2.88,.88,1.89)),
'03-fridge':((2.19,.45,-1.17),(-.42,1,-3.06)),
'04-cupboards':((1.12,.56,-.92),(3.52,1.06,-3.04)),
'05-rug':((4.16,.35,2.68),(2.27,.43,1.16)),
'06-breakfast':((1.65,.47,3.22),(3.41,.96,1.31)),
'10-bowls':((.88,.39,-1.32),(.494,.066,-.72)),
'11-oven':((2.38,.48,-1.43),(.825,.56,-2.95)),
'12-sun':((4.19,.56,-.03),(2.05,.78,1.78)),
'07-hall':((-.53,.49,-1.07),(.02,1.03,2.78)),
'08-stairs':((.38,.56,3.38),(.45,1.12,2.16)),
'09-landing':((-.49,3.23,-2.56),(.19,3.62,.92)),
}
def render(rooms,material,sun,sky,lamps,draft):
    scene=bpy.context.scene
    for room in rooms:
        for i,m in enumerate(room.mats):
            room.object.data.materials[i]=material(m,room.path)
    sun.data.energy=5.8
    for l in lamps:l.data.energy=0
    sky.inputs[1].default_value=0
    scene.cycles.max_bounces=0
    scene.cycles.samples=3 if draft else 5
    scene.cycles.use_denoising=True
    scene.render.resolution_x=640 if draft else 1280
    scene.render.resolution_y=400 if draft else 800
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG'
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.view_settings.exposure=.27
    data=bpy.data.cameras.new('Cat')
    data.angle=math.radians(59)
    cam=bpy.data.objects.new('Cat',data)
    scene.collection.objects.link(cam)
    scene.camera=cam
    files=[]
    for name,(eye,aim) in shots.items():
        cam.location=(eye[0],-eye[2],eye[1])
        cam.rotation_euler=(V((aim[0],-aim[2],aim[1]))-cam.location).to_track_quat('-Z','Y').to_euler()
        path=WORK/f'kitchen-{name}.png'
        files.append(str(path))
        scene.render.filepath=str(path)
        bpy.ops.render.render(write_still=True)
    subprocess.run(['magick','montage',*files,'-tile','3x4','-background','#281e1b','-geometry','480x300+3+3',str(WORK/'contact.png')],check=True)
