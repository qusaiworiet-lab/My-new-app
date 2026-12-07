import os
from PIL import Image

base = "android/app/src/main"

# permissions for notifications and timed reminders
path = base + "/AndroidManifest.xml"
m = open(path).read()
if "POST_NOTIFICATIONS" not in m:
    perms = ('<uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>\n'
             '    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM"/>\n'
             '    <uses-permission android:name="android.permission.USE_EXACT_ALARM"/>\n'
             '    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/>\n'
             '    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>\n'
             '    <uses-permission android:name="android.permission.VIBRATE"/>\n'
             '    ')
    m = m.replace("<application", perms + "<application", 1)
    open(path, "w").write(m)

# launcher icons from icon-512.png
import sys
src = Image.open(sys.argv[1] if len(sys.argv) > 1 else "icon-512.png").convert("RGBA")
for d, s in [("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)]:
    folder = base + "/res/mipmap-" + d
    if not os.path.isdir(folder):
        continue
    for name in ("ic_launcher.png", "ic_launcher_round.png"):
        src.resize((s, s), Image.LANCZOS).save(folder + "/" + name)
    F = s * 108 // 48
    inner = int(F * 0.66)
    fg = Image.new("RGBA", (F, F), (0, 0, 0, 0))
    fg.paste(src.resize((inner, inner), Image.LANCZOS), ((F - inner) // 2, (F - inner) // 2))
    fg.save(folder + "/ic_launcher_foreground.png")

open(base + "/res/values/ic_launcher_background.xml", "w").write(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
    '    <color name="ic_launcher_background">#062816</color>\n</resources>\n')

# adhan notification sound (optional): noor/audio/adhan.mp3 -> res/raw/adhan.mp3
import shutil
a = "noor/audio/adhan.mp3"
if os.path.isfile(a):
    os.makedirs(base + "/res/raw", exist_ok=True)
    shutil.copy(a, base + "/res/raw/adhan.mp3")
    print("adhan sound included")

# ---- Android TV support ----
import re
m = open(path).read()
if "android.software.leanback" not in m:
    feats = ('<uses-feature android:name="android.software.leanback" android:required="false"/>\n'
             '    <uses-feature android:name="android.hardware.touchscreen" android:required="false"/>\n'
             '    <uses-feature android:name="android.hardware.location.gps" android:required="false"/>\n'
             '    ')
    m = m.replace("<application", feats + "<application", 1)
    m = re.sub(r'(<category android:name="android.intent.category.LAUNCHER"\s*/>)',
               r'\1\n                <category android:name="android.intent.category.LEANBACK_LAUNCHER"/>', m, count=1)
    m = m.replace("<application", '<application android:banner="@drawable/banner"', 1)
    open(path, "w").write(m)

# 320x180 banner shown on the Android TV home screen
from PIL import ImageDraw, ImageFont
W, H = 640, 360
ban = Image.new("RGB", (W, H), (3, 20, 11))
d = ImageDraw.Draw(ban)
for y in range(H):
    c = int(20 + 40 * y / H)
    d.line([(0, y), (W, y)], fill=(6, c + 20, 14 + c // 3))
ic = src.resize((190, 190), Image.LANCZOS)
ban.paste(ic, (60, 85), ic)
font = None
for fp in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf"):
    if os.path.isfile(fp):
        font = ImageFont.truetype(fp, 92); break
if font is None:
    font = ImageFont.load_default()
d.text((285, 105), "Noor", fill=(217, 249, 157), font=font)
os.makedirs(base + "/res/drawable", exist_ok=True)
ban.save(base + "/res/drawable/banner.png")

# keep the screen on while running on a TV
act = base + "/java/com/noor/prayer/MainActivity.java"
if os.path.isfile(act):
    open(act, "w").write("""package com.noor.prayer;

import android.app.UiModeManager;
import android.content.res.Configuration;
import android.os.Bundle;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        UiModeManager ui = (UiModeManager) getSystemService(UI_MODE_SERVICE);
        if (ui != null && ui.getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
    }
}
""")
