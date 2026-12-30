import bpy, sys
a = sys.argv[sys.argv.index('--') + 1:]
im = bpy.data.images.load(a[0]); s = bpy.context.scene.render.image_settings
s.file_format = 'WEBP'; s.quality = 88; s.color_mode = 'RGBA'; bpy.context.scene.view_settings.view_transform = 'Standard'
bpy.context.scene.display_settings.display_device = 'sRGB'
im.alpha_mode = 'CHANNEL_PACKED'
im.save_render(a[1])
