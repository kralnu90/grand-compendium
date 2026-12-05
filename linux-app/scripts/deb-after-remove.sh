#!/bin/bash
# Grand Tabletop Compendium .deb: tidy up after removing.
if type update-alternatives >/dev/null 2>&1; then update-alternatives --remove 'grand-compendium' '/opt/Grand Tabletop Compendium/grand-compendium' || true; else rm -f '/usr/bin/grand-compendium'; fi
if [ -f /etc/apparmor.d/grand-compendium ]; then
  if hash apparmor_parser 2>/dev/null; then apparmor_parser --remove /etc/apparmor.d/grand-compendium >/dev/null 2>&1 || true; fi
  rm -f /etc/apparmor.d/grand-compendium
fi
