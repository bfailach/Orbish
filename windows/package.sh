#!/bin/bash
# Makes Orbish-Setup.exe and orbish-windows-<version>.zip, with their checksums.
# Both hold the same: Orbish, its libraries from npm, and the official Electron
# program. That program is only renamed, never changed: Windows
# has seen it on many PCs, while a file of our own making is new and was
# taken for a virus once. The installer is made by the official NSIS, a Windows
# program, so Wine is needed elsewhere. Usage: ./package.sh <output folder>
set -euo pipefail
out=$(realpath "$1") # before the folder changes
cd "$(dirname "$0")"

ELECTRON_VERSION=v45.8.2
ELECTRON=electron-$ELECTRON_VERSION-win32-x64.zip
ELECTRON_SUM=995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3
NSIS_VERSION=3.11
NSIS_SUM=c7d27f780ddb6cffb4730138cd1591e841f4b7edb155856901cdf5f214394fa1

version=$(node -p 'require("./package.json").version')
grep -q "VERSION = \"$version\"" server.mjs || { echo "server.mjs has another version than package.json" >&2; exit 1; }
[ "v$(node -p 'require("./package.json").devDependencies.electron')" = "$ELECTRON_VERSION" ] || { echo "package.json has another version of Electron" >&2; exit 1; }
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
root=$build/Orbish
app=$root/resources/app
mkdir -p "$root"

curl -fsSL -o "$build/electron.zip" "https://github.com/electron/electron/releases/download/$ELECTRON_VERSION/$ELECTRON"
echo "$ELECTRON_SUM  $build/electron.zip" | sha256sum --check --quiet
unzip -q "$build/electron.zip" -d "$root"
mv "$root/electron.exe" "$root/Orbish.exe"
mv "$root/LICENSE" "$root/LICENSE.electron.txt"
rm "$root/resources/default_app.asar"
find "$root/locales" -name '*.pak' ! -name en-US.pak -delete

mkdir "$app"
cp -r main.mjs server.mjs copies.mjs folders.mjs voices.mjs hearing.mjs tones.mjs silero_vad.onnx unpack.mjs placement.mjs icon.ico web package.json package-lock.json "$app/"
(cd "$app" && npm ci --silent --omit=dev --os=win32 --cpu=x64)
find "$app/node_modules" -type d -empty -delete
sed 's/$/\r/' README.md > "$root/README.txt"
sed 's/$/\r/' ../LICENSE > "$root/LICENSE.txt"

zip=orbish-windows-$version.zip
setup=Orbish-Setup.exe # the same name for every version, so that links to the latest one keep working
rm -f "${out:?}/${zip:?}"
(cd "$build" && zip -qr "$out/$zip" Orbish)

curl -fsSL -o "$build/nsis.zip" "https://downloads.sourceforge.net/project/nsis/NSIS%203/$NSIS_VERSION/nsis-$NSIS_VERSION.zip"
echo "$NSIS_SUM  $build/nsis.zip" | sha256sum --check --quiet
unzip -q "$build/nsis.zip" -d "$build"
# What the uninstaller deletes beside the folders.
find "$root" -maxdepth 1 -type f -printf 'Delete "$INSTDIR\\%f"\n' > "$build/files.nsh"
if [ "${OS:-}" = Windows_NT ]; then
  windows() { MSYS2_ARG_CONV_EXCL='*' "$@"; }
  at() { cygpath -w "$1"; }
else
  # Wine 9 crashes when it starts in some environments, so it gets a small one.
  windows() { env -i HOME="$HOME" PATH="$PATH" LANG=C.UTF-8 WINEDEBUG=-all WINEPREFIX="${WINEPREFIX:-$HOME/.wine}" wine "$@"; }
  at() { echo "Z:${1//\//\\}"; }
fi
windows "$build/nsis-$NSIS_VERSION/makensis.exe" -V2 -WX -INPUTCHARSET UTF8 \
  "-DVERSION=$version" "-DSOURCE=$(at "$root")" "-DFILES=$(at "$build/files.nsh")" "-DOUT=$(at "$build/$setup")" "$(at "$PWD/installer/orbish.nsi")"
mv "$build/$setup" "$out/$setup"

(cd "$out" && sha256sum "$setup" "$zip" > SHA256SUMS.txt)
echo "$out/$setup"
echo "$out/$zip"
