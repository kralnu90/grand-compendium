#!/bin/bash
# Grand Tabletop Compendium .deb: runs after installing (electron-builder's own steps, with the AppArmor profile pointing at
# the real Electron binary, grand-compendium.bin, because grand-compendium is the small launcher in front of it).
APP_DIR='/opt/Grand Tabletop Compendium'

if type update-alternatives >/dev/null 2>&1; then
    if [ -L '/usr/bin/grand-compendium' -a -e '/usr/bin/grand-compendium' -a "`readlink '/usr/bin/grand-compendium'`" != '/etc/alternatives/grand-compendium' ]; then
        rm -f '/usr/bin/grand-compendium'
    fi
    update-alternatives --install '/usr/bin/grand-compendium' 'grand-compendium' "$APP_DIR/grand-compendium" 100 || ln -sf "$APP_DIR/grand-compendium" '/usr/bin/grand-compendium'
else
    ln -sf "$APP_DIR/grand-compendium" '/usr/bin/grand-compendium'
fi

# Systems with no user namespaces at all get the setuid sandbox helper.
if ! { [[ -L /proc/self/ns/user ]] && unshare --user true; }; then
    chmod 4755 "$APP_DIR/chrome-sandbox" || true
else
    chmod 0755 "$APP_DIR/chrome-sandbox" || true
fi

if hash update-mime-database 2>/dev/null; then update-mime-database /usr/share/mime || true; fi
if hash update-desktop-database 2>/dev/null; then update-desktop-database /usr/share/applications || true; fi

# Ubuntu 24.04+ (and Pop!_OS 24.04): allow the app's own sandbox to use user namespaces.
PROFILE=/etc/apparmor.d/grand-compendium
if [ -d /etc/apparmor.d ] && hash apparmor_parser 2>/dev/null; then
  TMP=$(mktemp)
  cat > "$TMP" <<'PROFILE_END'
# Grand Tabletop Compendium: lets Chromium's sandbox create user namespaces (Ubuntu 24.04+ restricts them).
abi <abi/4.0>,
include <tunables/global>

profile grand-compendium "/opt/Grand Tabletop Compendium/grand-compendium.bin" flags=(unconfined) {
  userns,

  include if exists <local/grand-compendium>
}
PROFILE_END
  if apparmor_parser --skip-kernel-load --debug "$TMP" > /dev/null 2>&1; then
    cp -f "$TMP" "$PROFILE"
    if ! { [ -x '/usr/bin/ischroot' ] && /usr/bin/ischroot; }; then
      apparmor_parser --replace --write-cache --skip-read-cache "$PROFILE" || true
    fi
  else
    echo "Grand Tabletop Compendium: this AppArmor can't read the profile (older system) - not needed there."
  fi
  rm -f "$TMP"
fi
