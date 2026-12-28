#!/usr/bin/env bash
# Vide le presse-papier macOS dans .task-shots/<nom>.png.
#
# Sert à attacher une capture à une tâche : on capture avec Cmd+Ctrl+Shift+4
# (le Ctrl envoie dans le presse-papier au lieu du Desktop), puis ce script
# écrit le PNG sur disque et affiche le chemin à mettre dans la tâche.
#
#   ./scripts/clip-shot.sh landing-hero-spacing
#
# Sort en erreur si le presse-papier ne contient pas d'image — un chemin
# écrit dans une tâche doit pointer vers un fichier qui existe vraiment.

set -euo pipefail

if [ $# -lt 1 ]; then
  echo "usage: $0 <nom-parlant>   (ex: landing-hero-spacing)" >&2
  exit 2
fi

name="${1%.png}"
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
dir="$root/.task-shots"
out="$dir/$name.png"

mkdir -p "$dir"

osascript \
  -e "set f to open for access POSIX file \"$out\" with write permission" \
  -e "set eof f to 0" \
  -e "write (the clipboard as «class PNGf») to f" \
  -e "close access f" >/dev/null 2>&1 || {
    # close access même si l'écriture a échoué, sinon le handle fuit
    osascript -e "try" -e "close access POSIX file \"$out\"" -e "end try" >/dev/null 2>&1 || true
    rm -f "$out"
    echo "Pas d'image dans le presse-papier." >&2
    echo "Capture avec Cmd+Ctrl+Shift+4, puis relance." >&2
    exit 1
  }

# Vérifier l'effet réel, pas le code de retour d'osascript
if [ ! -s "$out" ] || ! file -b "$out" | grep -q "PNG image data"; then
  rm -f "$out"
  echo "Le presse-papier n'a pas produit de PNG valide." >&2
  exit 1
fi

echo "$out"
file -b "$out" >&2
