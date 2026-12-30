# Turns the big ground picture into a small file: blender -b -P tools/to_webp.py -- in.png out.webp [size] [quality]
import bpy, sys
a = sys.argv[sys.argv.index('--') + 1:]
im = bpy.data.images.load(a[0])
if len(a) > 2: im.scale(int(a[2]), int(a[2]))
s = bpy.context.scene.render.image_settings
s.file_format = 'WEBP'; s.quality = int(a[3]) if len(a) > 3 else 80; s.color_mode = 'RGB'
scene = bpy.context.scene
scene.display_settings.display_device = 'sRGB'
scene.view_settings.view_transform = 'Standard'
im.save_render(a[1])
print('SAVED', a[1])
