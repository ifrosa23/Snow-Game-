#!/usr/bin/env bash
# Hace la app de Android: mete el juego, tal cual está en esta carpeta, en una app de una sola ventana (android/) y la firma.
#
#   tools/apk.sh [salida.apk]            por defecto, Alud.apk
#
# Necesita Java 17 o posterior. El kit de Android sale de ANDROID_HOME; si no está o le falta algo, se baja de Google lo justo a KIT (~/.cache/alud-kit).
# La firma sale de CLAVE (~/.alud.keystore), con la contraseña de CLAVE_PASS. Si no existe se crea. Hay que conservarla y no subirla a ningún sitio:
# Android solo deja actualizar una app instalada si la nueva lleva la misma firma.
# PRUEBAS=1 hace una app depurable, para mirarla por dentro desde el ordenador.
set -euo pipefail
cd "$(dirname "$0")/.."
SAL=$(realpath -m "${1:-Alud.apk}"); BT=35.0.0; API=35
KIT=${ANDROID_HOME:-}; [ -x "$KIT/build-tools/$BT/aapt2" ] && [ -f "$KIT/platforms/android-$API/android.jar" ] || KIT=${KIT_ALUD:-$HOME/.cache/alud-kit}
CLAVE=${CLAVE:-$HOME/.alud.keystore}; export CLAVE_PASS=${CLAVE_PASS:-alud-de-nieve}
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT

baja() { # fichero de Google, su suma y dónde va
  curl -fsSL --retry 4 -o "$T/kit.zip" "https://dl.google.com/android/repository/$1"
  echo "$2  $T/kit.zip" | sha1sum -c --quiet -; mkdir -p "$T/kit" "$(dirname "$3")"; unzip -q "$T/kit.zip" -d "$T/kit"; mv "$T"/kit/* "$3"; rm -r "$T/kit" "$T/kit.zip"
}
[ -x "$KIT/build-tools/$BT/aapt2" ] || { echo "Bajando las herramientas de Android…"; baja build-tools_r35_linux.zip 2cfaa0bbb2336e9ec18ed3ecea84fa2e2af607bc "$KIT/build-tools/$BT"; }
[ -f "$KIT/platforms/android-$API/android.jar" ] || { echo "Bajando la plataforma…"; baja platform-35_r02.zip 0bb560a90a7a2cbd0dd8348224d518b638fe7949 "$KIT/platforms/android-$API"; }
B=$KIT/build-tools/$BT; JAR=$KIT/platforms/android-$API/android.jar

# El juego va entero dentro, en assets/juego
mkdir -p "$T/assets/juego" "$T/clases" "$T/gen"; cp -r index.html style.css src assets vendor "$T/assets/juego/"
N=$(git rev-list --count HEAD 2>/dev/null || echo 1)
"$B/aapt2" compile --dir android/res -o "$T/res.zip"
"$B/aapt2" link -o "$T/base.apk" -I "$JAR" --manifest android/AndroidManifest.xml -A "$T/assets" --java "$T/gen" -0 .woff2 \
  --min-sdk-version 26 --target-sdk-version $API --version-code "$N" --version-name "1.0.$N" ${PRUEBAS:+--debug-mode} "$T/res.zip"

javac -nowarn -Xlint:-options -encoding UTF-8 -source 11 -target 11 -classpath "$JAR" -d "$T/clases" "$T"/gen/juego/alud/R.java android/src/juego/alud/*.java
"$B/d8" --release --min-api 26 --lib "$JAR" --output "$T" "$T"/clases/juego/alud/*.class
(cd "$T" && zip -q -X base.apk classes.dex)
"$B/zipalign" -f -P 16 4 "$T/base.apk" "$T/listo.apk"

[ -f "$CLAVE" ] || { echo "Creando la firma en $CLAVE: guárdala bien, sin ella no se puede actualizar la app"; keytool -genkeypair -keystore "$CLAVE" -storetype PKCS12 -storepass:env CLAVE_PASS -alias alud -keyalg RSA -keysize 3072 -validity 18250 -dname "CN=Alud" 2>/dev/null; chmod 600 "$CLAVE"; }
"$B/apksigner" sign --ks "$CLAVE" --ks-key-alias alud --ks-pass env:CLAVE_PASS --min-sdk-version 26 --out "$SAL" "$T/listo.apk"
rm -f "$SAL.idsig"; "$B/apksigner" verify --min-sdk-version 26 "$SAL"
echo "$SAL · versión 1.0.$N · $(du -h "$SAL" | cut -f1)"
