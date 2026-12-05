import os
from PIL import Image

base = "android/app/src/main"

# permissions for notifications and timed reminders
path = base + "/AndroidManifest.xml"
m = open(path).read()
if "POST_NOTIFICATIONS" not in m:
    perms = ('<uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>\n'
             '    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM"/>\n'
             '    ')
    m = m.replace("<application", perms + "<application", 1)
    open(path, "w").write(m)

# launcher icons from icon-512.png
src = Image.open("icon-512.png").convert("RGBA")
for d, s in [("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)]:
    folder = base + "/res/mipmap-" + d
    if not os.path.isdir(folder):
        continue
    for name in ("ic_launcher.png", "ic_launcher_round.png"):
        src.resize((s, s), Image.LANCZOS).save(folder + "/" + name)
    F = s * 108 // 48
    inner = int(F * 0.56)
    fg = Image.new("RGBA", (F, F), (0, 0, 0, 0))
    fg.paste(src.resize((inner, inner), Image.LANCZOS), ((F - inner) // 2, (F - inner) // 2))
    fg.save(folder + "/ic_launcher_foreground.png")

open(base + "/res/values/ic_launcher_background.xml", "w").write(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
    '    <color name="ic_launcher_background">#6A58D6</color>\n</resources>\n')
