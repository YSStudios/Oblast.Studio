#!/bin/zsh -l
# Open a fresh session for the local production intro.
set -e
cd "${0:A:h}"
base=http://127.0.0.1:3007
if curl -fsI "$base/media/flight/fused.glb" >/dev/null; then
  open "$base/?intro"
  exit
fi
if ! command -v pnpm >/dev/null && [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  source "$HOME/.nvm/nvm.sh"
fi
if [[ ! -x node_modules/.bin/next ]]; then
  pnpm install --frozen-lockfile
fi
if [[ ! -f .next/BUILD_ID ]]; then
  pnpm build
fi
(
  for i in {1..60}; do
    if curl -fsI "$base/media/flight/fused.glb" >/dev/null; then
      open "$base/?intro"
      exit
    fi
    sleep 0.25
  done
) &
print "Leave this window open while presenting. Press Control-C to stop."
exec pnpm start -H 127.0.0.1 -p 3007
